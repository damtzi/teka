import { LinkChanged } from "@teka/api";
import { FetchFailure, LinkId, LinkUrl } from "@teka/domain";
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

// Why the current try would be the last, kept on the link while it is `pending`. The API doesn't show it
// until the link settles.
const noteFailure = Effect.fnUntraced(function* (linkId: LinkId, failure: FetchFailure) {
	const sql = yield* SqlClient.SqlClient;
	yield* sql`
		UPDATE links SET failure = ${failure} WHERE id = ${linkId} AND status = 'pending'
	`.pipe(Effect.orDie);
});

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

	// When Cloudflare stops a try for using too much CPU, no code runs after it to say so. So the note
	// goes first, and a try that gets to its end replaces it.
	yield* noteFailure(linkId, "too_heavy");
	const outcome = yield* fetchPage(row.url.href).pipe(
		Effect.tapError(() => noteFailure(linkId, "unreachable"))
	);
	yield* settleAndNotify(
		linkId,
		Outcome.$match(outcome, {
			Ready: ({ article }) => ({ status: "ready", article }) as const,
			TooLarge: () => ({ status: "too_large", failure: null }) as const,
			Failed: ({ status, failure }) => ({ status, failure })
		})
	);
});

const GivenUpRow = Schema.Struct({
	status: Schema.String,
	failure: Schema.NullOr(FetchFailure)
});

/** The dead-letter queue's consumer: retries ran out, so the link is `failed`, as the last try noted. */
export const giveUp = Effect.fn("giveUp")(function* (linkId: LinkId) {
	const sql = yield* SqlClient.SqlClient;
	const [row] = yield* sql`SELECT status, failure FROM links WHERE id = ${linkId}`.pipe(
		Effect.flatMap(Schema.decodeUnknownEffect(Schema.Array(GivenUpRow))),
		Effect.orDie
	);
	if (row?.status !== "pending") return;
	yield* settleAndNotify(linkId, { status: "failed", failure: row.failure ?? "unreachable" });
});

export const decodeMessage = Schema.decodeUnknownOption(Schema.Struct({ linkId: LinkId }));
