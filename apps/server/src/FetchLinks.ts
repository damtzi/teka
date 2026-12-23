import { LinkChanged } from "@teka/api";
import { LinkId, LinkUrl } from "@teka/domain";
import { Effect, Schema } from "effect";
import { SqlClient } from "effect/sql";
import { fetchPage, Outcome } from "./extract/fetchPage.ts";
import { LinkContentStore } from "./LinkContentStore.ts";
import { LiveUpdates } from "./LiveUpdates.ts";

// What the queue consumers do with one message (ADR 8), apart from Cloudflare's wiring in
// `Worker.ts`. Each message is `{ linkId }`. Both tell the link's owner when they settle it (ADR 9).

type Settled = Parameters<LinkContentStore["Service"]["settle"]>[1];

const settleAndNotify = Effect.fnUntraced(function* (linkId: LinkId, outcome: Settled) {
	const store = yield* LinkContentStore;
	const live = yield* LiveUpdates;
	const owner = yield* store.settle(linkId, outcome);
	if (owner !== null)
		yield* live.notify(owner, new LinkChanged({ id: linkId, status: outcome.status }));
});

const PendingRow = Schema.Struct({ url: LinkUrl, status: Schema.String });

/**
 * Fetches one link and settles it. Fails with `Transient` when the queue should try again; every
 * other ending is written by `settle` and succeeds, so the message is acked.
 */
export const fetchLink = Effect.fn("fetchLink")(function* (linkId: LinkId) {
	const sql = yield* SqlClient.SqlClient;
	const [row] = yield* sql`SELECT url, status FROM links WHERE id = ${linkId}`.pipe(
		Effect.flatMap(Schema.decodeUnknownEffect(Schema.Array(PendingRow))),
		Effect.orDie
	);
	// Deleted since it was queued, or settled by an earlier delivery of the same message.
	if (row === undefined || row.status !== "pending") return;

	const outcome = yield* fetchPage(row.url.href);
	yield* settleAndNotify(
		linkId,
		Outcome.$match(outcome, {
			Ready: ({ article }) => ({ status: "ready", article }) as const,
			TooLarge: () => ({ status: "too_large", failure: null }) as const,
			Failed: ({ status, failure }) => ({ status, failure })
		})
	);
});

/** The dead-letter queue's consumer: retries ran out, so the link is `failed`. */
export const giveUp = Effect.fn("giveUp")(function* (linkId: LinkId) {
	const sql = yield* SqlClient.SqlClient;
	const [row] = yield* sql<{ status: string }>`SELECT status FROM links WHERE id = ${linkId}`.pipe(
		Effect.orDie
	);
	if (row?.status !== "pending") return;
	yield* settleAndNotify(linkId, { status: "failed", failure: "unreachable" });
});

export const decodeMessage = Schema.decodeUnknownOption(Schema.Struct({ linkId: LinkId }));
