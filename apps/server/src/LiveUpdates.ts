import { LiveMessage, type LiveEvent } from "@teka/api";
import type { UserId } from "@teka/domain";
import { Context, Effect, Layer, Schema } from "effect";

// Tells a user's open tabs that something changed (ADR 9). The Worker sends to the user's Durable
// Object; tests record what was sent.
//
// At most once: a push that fails is logged and dropped, never failing the caller (a failed push
// must not retry a queue message). Tabs refetch everything when they reconnect, so a lost push
// never leaves stale data.

export class LiveUpdates extends Context.Service<
	LiveUpdates,
	{ readonly notify: (userId: UserId, event: LiveEvent) => Effect.Effect<void> }
>()("@teka/server/LiveUpdates") {
	/** Sends through `broadcast`, which reaches the user's Durable Object. */
	static readonly make = (
		broadcast: (userId: UserId, message: string) => Effect.Effect<unknown, unknown>
	) =>
		LiveUpdates.of({
			notify: Effect.fn("LiveUpdates.notify")(function* (userId, event) {
				const message = Schema.encodeSync(LiveMessage)(event);
				yield* broadcast(userId, message).pipe(
					Effect.catchCause((cause) => Effect.logWarning("Couldn't push a change", userId, cause))
				);
			})
		});

	/** Remembers what was sent, for tests. */
	static readonly layerTest = (sent: Array<readonly [UserId, LiveEvent]>) =>
		Layer.succeed(LiveUpdates, {
			notify: (userId, event) => Effect.sync(() => void sent.push([userId, event]))
		});
}
