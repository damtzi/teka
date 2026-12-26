import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { splitSqliteStatements } from "@alchemy.run/sql/SqlFile";
import { assert, describe, it } from "@effect/vitest";
import { betterAuth } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { Effect } from "effect";
import { HttpServerResponse } from "effect/http";
import { withCookies } from "./Auth.ts";
import { deleteAccount } from "./DeleteAccount.ts";
import { migrations } from "./TestDatabase.ts";

// Deleting an account and changing a name, through better-auth with the Worker's options and its D1 adapter,
// over the real tables: better-auth's and every migration.

/** What better-auth uses of D1, over SQLite. Like D1, it has no interactive transactions. */
const d1Over = (database: DatabaseSync) => {
	const prepare = (sql: string, params: ReadonlyArray<SQLInputValue> = []) => ({
		bind: (...values: ReadonlyArray<SQLInputValue>) => prepare(sql, values),
		all: async () => {
			const statement = database.prepare(sql);
			if (statement.columns().length > 0) {
				return { success: true, results: statement.all(...params), meta: { changes: 0 } };
			}
			const { changes, lastInsertRowid } = statement.run(...params);
			return {
				success: true,
				results: [],
				meta: { changes: Number(changes), last_row_id: Number(lastInsertRowid) }
			};
		}
	});
	return {
		prepare,
		batch: async (statements: ReadonlyArray<{ all: () => Promise<unknown> }>) => {
			const results = [];
			for (const statement of statements) results.push(await statement.all());
			return results;
		},
		exec: async (sql: string) => database.exec(sql)
	};
};

const password = "correct horse battery";

const setup = async () => {
	const database = new DatabaseSync(":memory:");
	database.exec("PRAGMA foreign_keys = ON");
	const options = {
		...withCookies(false),
		secret: "a secret that is only used in tests",
		baseURL: "https://teka.test",
		logger: { disabled: true }
	};
	await (await getMigrations({ ...options, database })).runMigrations();
	for (const { sql } of migrations) {
		for (const statement of splitSqliteStatements(sql)) database.exec(statement);
	}
	const auth = betterAuth({ ...options, database: d1Over(database) as never });
	const post = (path: string, body: object, cookie = "") =>
		auth.handler(
			new Request(`https://teka.test/api/auth${path}`, {
				method: "POST",
				headers: {
					"content-type": "application/json",
					origin: "https://teka.test",
					"cf-connecting-ip": "192.0.2.1",
					cookie
				},
				body: JSON.stringify(body)
			})
		);
	const run = (sql: string, ...params: ReadonlyArray<SQLInputValue>) =>
		void database.prepare(sql).run(...params);
	/** An account with a row in every table. */
	const signUp = async (name: string) => {
		const response = await post("/sign-up/email", {
			name,
			email: `${name}@example.com`,
			password
		});
		const { user } = (await response.json()) as { user: { id: string } };
		const at = "2026-12-26T10:00:00.000Z";
		run("INSERT INTO folders VALUES (?, ?, 'Design', 'design')", `folder-${name}`, user.id);
		run("INSERT INTO tags VALUES (?, ?, 'databases')", `tag-${name}`, user.id);
		run(
			`INSERT INTO links (id, user_id, url, normalized_url, title, saved_at, folder_id)
			 VALUES (?, ?, 'https://example.com', 'https://example.com', 'Some title', ?, ?)`,
			`link-${name}`,
			user.id,
			at,
			`folder-${name}`
		);
		run(
			`INSERT INTO link_content (link_id, kind, reading_minutes, body, fetched_at)
			 VALUES (?, 'article', 1, '<p>Text</p>', ?)`,
			`link-${name}`,
			at
		);
		run("INSERT INTO link_tags VALUES (?, ?, ?)", `link-${name}`, `tag-${name}`, user.id);
		run(
			"INSERT INTO notes VALUES (?, ?, ?, 'A note', ?, NULL)",
			`note-${name}`,
			user.id,
			`link-${name}`,
			at
		);
		return {
			id: user.id,
			cookie: response.headers
				.getSetCookie()
				.map((cookie) => cookie.split(";")[0])
				.join("; ")
		};
	};
	/** Every row of every table, except those that belong to nobody or are the index's own. */
	const rows = () => {
		const tables = database
			.prepare(
				`SELECT name FROM pragma_table_list
				 WHERE schema = 'main' AND type IN ('table', 'virtual')
				 AND name NOT LIKE 'sqlite_%' AND name NOT IN ('rateLimit', 'verification')`
			)
			.all()
			.map((row) => String(row["name"]));
		return Object.fromEntries(
			tables.map((name) => [name, database.prepare(`SELECT * FROM "${name}"`).all()])
		);
	};
	return { database, post, signUp, rows };
};

const counts = (rows: Record<string, ReadonlyArray<unknown>>) =>
	Object.fromEntries(Object.entries(rows).map(([name, list]) => [name, list.length]));

describe("deleting an account", () => {
	it("removes every row of that user and none of another's", async () => {
		const { signUp, rows, post } = await setup();
		await signUp("bob");
		const before = rows();
		// A new table has to be filled above, or this test wouldn't cover it.
		assert.deepStrictEqual(
			Object.entries(counts(before)).filter(([, count]) => count === 0),
			[]
		);
		const alice = await signUp("alice");
		assert.isTrue(Object.values(counts(rows())).every((count) => count === 2));

		const response = await post("/delete-user", { password }, alice.cookie);
		assert.strictEqual(response.status, 200);
		assert.deepStrictEqual(rows(), before);
		// The cookie goes too.
		assert.match(response.headers.get("set-cookie") ?? "", /session_token=; Max-Age=0/);
	});

	it("needs the password, also right after signing in", async () => {
		const { signUp, rows, post } = await setup();
		const { cookie } = await signUp("alice");
		const before = counts(rows());
		assert.strictEqual((await post("/delete-user", {}, cookie)).status, 400);
		const wrong = await post("/delete-user", { password: "not her password" }, cookie);
		assert.strictEqual(wrong.status, 400);
		assert.strictEqual(((await wrong.json()) as { code: string }).code, "INVALID_PASSWORD");
		assert.strictEqual((await post("/delete-user", { password })).status, 401);
		assert.deepStrictEqual(counts(rows()), before);
	});

	it("deletes nothing when it fails, so the user can still sign in", async () => {
		const { database, signUp, rows, post } = await setup();
		const { cookie } = await signUp("alice");
		const before = rows();
		database.exec(
			`CREATE TRIGGER fails BEFORE DELETE ON "user" BEGIN SELECT RAISE(ABORT, 'no'); END`
		);
		assert.strictEqual((await post("/delete-user", { password }, cookie)).status, 500);
		assert.deepStrictEqual(rows(), before);
		const signIn = await post("/sign-in/email", { email: "alice@example.com", password });
		assert.strictEqual(signIn.status, 200);
	});

	it("allows five tries a minute", async () => {
		const { signUp, post } = await setup();
		const { cookie } = await signUp("alice");
		const statuses: Array<number> = [];
		for (let i = 0; i < 6; i++) {
			statuses.push((await post("/delete-user", { password: "wrong one" }, cookie)).status);
		}
		assert.deepStrictEqual(statuses, [400, 400, 400, 400, 400, 429]);
	});
});

describe("a user's name", () => {
	it("can be changed, on one line", async () => {
		const { database, signUp, post } = await setup();
		const { cookie } = await signUp("alice");
		const name = () => database.prepare(`SELECT name FROM "user"`).get()?.["name"];
		assert.strictEqual((await post("/update-user", { name: " Ada  King " }, cookie)).status, 200);
		assert.strictEqual(name(), "Ada King");
		for (const refused of ["", "  ", "a".repeat(101)]) {
			assert.strictEqual((await post("/update-user", { name: refused }, cookie)).status, 400);
		}
		assert.strictEqual(name(), "Ada King");
	});

	it("is checked at sign-up too", async () => {
		const { post } = await setup();
		const response = await post("/sign-up/email", {
			name: " ",
			email: "ada@example.com",
			password
		});
		assert.strictEqual(response.status, 400);
	});
});

const deleteWith = (session: { user: { id: string } } | null, status: number, failing = false) => {
	const closed: Array<string> = [];
	return deleteAccount(
		Effect.succeed(session),
		Effect.succeed(HttpServerResponse.empty({ status })),
		(userId) =>
			Effect.sync(() => closed.push(userId)).pipe(
				Effect.andThen(failing ? Effect.die("unreachable") : Effect.void)
			)
	).pipe(Effect.map((response) => ({ status: response.status, closed })));
};

describe("telling the open tabs", () => {
	const alice = { user: { id: "alice" } };

	it.effect("happens once the account is deleted, and only then", () =>
		Effect.gen(function* () {
			assert.deepStrictEqual(yield* deleteWith(alice, 200), { status: 200, closed: ["alice"] });
			assert.deepStrictEqual(yield* deleteWith(alice, 400), { status: 400, closed: [] });
			assert.deepStrictEqual(yield* deleteWith(null, 401), { status: 401, closed: [] });
		})
	);

	it.effect("never makes a finished deletion look failed", () =>
		Effect.gen(function* () {
			assert.strictEqual((yield* deleteWith(alice, 200, true)).status, 200);
		})
	);
});
