import { readdirSync, readFileSync } from "node:fs";
import { splitSqliteStatements } from "@alchemy.run/sql/SqlFile";
import { SqliteClient } from "@effect/sql-sqlite-node";
import { Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";

// For tests: a fresh in-memory SQLite database with every migration applied, in order. better-auth
// owns the real `user` table, so a one-column stand-in satisfies the foreign keys.

const folder = new URL("../migrations/", import.meta.url);
export const migrations = readdirSync(folder)
	.filter((name) => name.endsWith(".sql"))
	.toSorted()
	.map((name) => ({ name, sql: readFileSync(new URL(name, folder), "utf8") }));

export const runMigration = (source: string) =>
	Effect.gen(function* () {
		const sql = yield* SqlClient.SqlClient;
		// Split as Alchemy does on a deploy: a trigger has `;` inside it.
		for (const statement of splitSqliteStatements(source)) yield* sql.unsafe(statement);
	});

/** The database after the migrations named, or all of them. */
export const TestDatabase = (upTo?: string) =>
	Layer.effectDiscard(
		Effect.gen(function* () {
			const sql = yield* SqlClient.SqlClient;
			yield* sql`PRAGMA foreign_keys = ON`;
			yield* sql`CREATE TABLE "user" (id TEXT PRIMARY KEY)`;
			yield* sql`INSERT INTO "user" (id) VALUES ('alice'), ('bob')`;
			for (const migration of migrations) {
				if (upTo !== undefined && migration.name > upTo) break;
				yield* runMigration(migration.sql);
			}
		})
	).pipe(Layer.provideMerge(SqliteClient.layer({ filename: ":memory:" })));
