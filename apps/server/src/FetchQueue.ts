import type { LinkId } from "@teka/domain";
import { Context, Effect, Layer } from "effect";

// Sends a link to be fetched in the background (ADR 8). The Worker sends to the Cloudflare Queue;
// tests record what was sent. A message is only the link's id, so a retry reads the current row.

export class FetchQueue extends Context.Service<
	FetchQueue,
	{ readonly send: (linkId: LinkId) => Effect.Effect<void> }
>()("@teka/server/FetchQueue") {
	/** Remembers what was sent, for tests. */
	static readonly layerTest = (sent: Array<LinkId>) =>
		Layer.succeed(FetchQueue, {
			send: (linkId) => Effect.sync(() => void sent.push(linkId))
		});
}
