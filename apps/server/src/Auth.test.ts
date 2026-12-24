import { DatabaseSync } from "node:sqlite";
import { assert, describe, it } from "@effect/vitest";
import { betterAuth } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { authOptions } from "./Auth.ts";

// The Worker's better-auth options over an in-memory SQLite database, with better-auth's tables.
// Each call to `start` is another better-auth instance on the same database.

const setup = async () => {
	const database = new DatabaseSync(":memory:");
	const options = {
		...authOptions,
		database,
		baseURL: "https://teka.test",
		secret: "a secret that is only used in tests"
	};
	const { runMigrations } = await getMigrations(options);
	await runMigrations();
	const start = () => {
		const auth = betterAuth(options);
		return async (path: string, ip: string, body: object, headers: Record<string, string> = {}) => {
			const response = await auth.handler(
				new Request(`https://teka.test/api/auth${path}`, {
					method: "POST",
					headers: {
						"content-type": "application/json",
						origin: "https://teka.test",
						"cf-connecting-ip": ip,
						...headers
					},
					body: JSON.stringify(body)
				})
			);
			return response.status;
		};
	};
	return { start, database };
};

const wrong = { email: "ada@example.com", password: "not her password" };

describe("rate limits", () => {
	it("refuses the sixth sign-in in a minute from one address, counted in the database", async () => {
		const { start, database } = await setup();
		const statuses: Array<number> = [];
		for (let i = 0; i < 6; i++) statuses.push(await start()("/sign-in/email", "192.0.2.1", wrong));
		assert.deepStrictEqual(statuses, [401, 401, 401, 401, 401, 429]);
		// Other Worker instances see the count only if it is stored.
		const rows = database.prepare(`SELECT count FROM "rateLimit"`).all();
		assert.deepStrictEqual(
			rows.map((row) => row["count"]),
			[5]
		);
		// Someone else is not held up.
		assert.strictEqual(await start()("/sign-in/email", "192.0.2.2", wrong), 401);
	});

	it("goes by Cloudflare's address, not one the client sends", async () => {
		const { start } = await setup();
		const post = start();
		const statuses: Array<number> = [];
		for (let i = 0; i < 6; i++) {
			statuses.push(
				await post("/sign-in/email", "192.0.2.1", wrong, { "x-forwarded-for": `198.51.100.${i}` })
			);
		}
		assert.strictEqual(statuses.at(-1), 429);
	});

	it("allows five new accounts an hour from one address", async () => {
		const { start } = await setup();
		const post = start();
		const statuses: Array<number> = [];
		for (let i = 0; i < 6; i++) {
			statuses.push(
				await post("/sign-up/email", "192.0.2.1", {
					name: "Ada",
					email: `ada${i}@example.com`,
					password: "correct horse battery"
				})
			);
		}
		assert.deepStrictEqual(statuses, [200, 200, 200, 200, 200, 429]);
	});
});
