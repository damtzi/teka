import type { FetchFailure, FetchStatus, LinkId, UserId } from "@teka/domain";
import { Context, DateTime, Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";
import type { Article } from "./extract/article.ts";

// The one place that reads and writes article bodies (ADR 8). Moving bodies to R2 later changes
// this file only. `settle` is where every fetch ends; it returns the link's owner, whom the caller
// tells (ADR 9). Triggers copy the title, site, author and excerpt to the search index (ADR 13).

type Owner = { readonly user_id: UserId };
const ownerOf = (rows: ReadonlyArray<Owner>) => rows[0]?.user_id ?? null;

export class LinkContentStore extends Context.Service<
	LinkContentStore,
	{
		/** The stored body of a link, if any. */
		readonly get: (linkId: LinkId) => Effect.Effect<{ readonly html: string } | null>;
		/**
		 * Records how fetching a link ended: the article and `ready`, or a status and reason. One D1
		 * batch, so the status never says `ready` without the article. Idempotent: an upsert, so a
		 * message delivered twice writes the same row. Returns the link's owner, or `null` when the
		 * link no longer exists.
		 */
		readonly settle: (
			linkId: LinkId,
			outcome:
				| { readonly status: "ready"; readonly article: Article }
				| {
						readonly status: Exclude<FetchStatus, "ready" | "pending">;
						readonly failure: FetchFailure | null;
				  }
		) => Effect.Effect<UserId | null>;
	}
>()("@teka/server/LinkContentStore") {
	static readonly layer = Layer.effect(
		LinkContentStore,
		Effect.gen(function* () {
			const sql = yield* SqlClient.SqlClient;

			const get = Effect.fn("LinkContentStore.get")(function* (linkId: LinkId) {
				const [row] = yield* sql<{ body: string }>`
						SELECT body FROM link_content WHERE link_id = ${linkId}
					`;
				return row === undefined ? null : { html: row.body };
			}, Effect.orDie);

			const settle = Effect.fn("LinkContentStore.settle")(function* (
				linkId: LinkId,
				outcome: Parameters<LinkContentStore["Service"]["settle"]>[1]
			) {
				if (outcome.status !== "ready") {
					// A refetch that fails keeps no stale article.
					const [, updated] = yield* sql.batch([
						sql`DELETE FROM link_content WHERE link_id = ${linkId}`,
						sql<Owner>`UPDATE links SET status = ${outcome.status}, failure = ${outcome.failure} WHERE id = ${linkId} RETURNING user_id`
					]);
					return ownerOf(updated);
				}
				const { article } = outcome;
				const now = DateTime.formatIso(yield* DateTime.now);
				// From `links`, so a link deleted while it was fetched stores nothing (ADR 10).
				const [, updated] = yield* sql.batch([
					sql`
							INSERT INTO link_content (link_id, kind, title, author, site_name, published_at, excerpt, reading_minutes, body, fetched_at)
							SELECT id, 'article', ${article.title}, ${article.author}, ${article.siteName}, ${article.publishedAt}, ${article.excerpt}, ${article.readingMinutes}, ${article.html}, ${now}
							FROM links WHERE id = ${linkId}
							ON CONFLICT (link_id) DO UPDATE SET
								kind = excluded.kind, title = excluded.title, author = excluded.author,
								site_name = excluded.site_name, published_at = excluded.published_at,
								excerpt = excluded.excerpt, reading_minutes = excluded.reading_minutes,
								body = excluded.body, fetched_at = excluded.fetched_at
						`,
					sql<Owner>`UPDATE links SET status = 'ready', failure = NULL WHERE id = ${linkId} RETURNING user_id`
				]);
				return ownerOf(updated);
			}, Effect.orDie);

			return LinkContentStore.of({ get, settle });
		})
	);
}
