import * as Cloudflare from "@alchemy.run/cloudflare";
import type * as cf from "@cloudflare/workers-types";
import { livePing, livePong } from "@teka/api";
import type { RuntimeContext } from "alchemy";
import { Effect } from "effect";

// One per user, named by the user id (ADR 9). Holds that user's open tabs as hibernatable
// WebSockets: Cloudflare keeps the sockets open and evicts the object when nothing happens, so an
// idle tab costs nothing. The Worker authenticates the upgrade before forwarding it here, so every
// socket in an object belongs to the same user and a change goes to all of them.

interface LiveUpdatesShape {
	/** Sends an encoded `LiveEvent` to every open tab. Returns how many tabs it reached. */
	readonly broadcast: (message: string) => Effect.Effect<number, never, RuntimeContext>;
	/** Sends a last message and closes every socket: the user was deleted (ADR 14). */
	readonly close: (message: string) => Effect.Effect<void, never, RuntimeContext>;
}

export class LiveUpdatesObject extends Cloudflare.DurableObject<
	LiveUpdatesObject,
	LiveUpdatesShape
>()("LiveUpdates") {}

// A global of the Workers runtime, not of Node (where the stack is planned): read when an object
// starts.
const autoResponse = () => {
	const { WebSocketRequestResponsePair: Pair } = globalThis as unknown as {
		WebSocketRequestResponsePair: typeof cf.WebSocketRequestResponsePair;
	};
	return new Pair(livePing, livePong);
};

export const LiveUpdatesObjectLive = LiveUpdatesObject.make(
	Effect.gen(function* () {
		const state = yield* Cloudflare.DurableObjectState;

		return Effect.gen(function* () {
			// The tabs' keep-alive, answered by Cloudflare without waking the object.
			yield* state.setWebSocketAutoResponse(autoResponse());

			return {
				// The Worker forwards `GET /api/live` here once it knows the user.
				fetch: Effect.gen(function* () {
					const [response] = yield* Cloudflare.upgrade();
					return response;
				}),
				broadcast: (message: string) =>
					Effect.gen(function* () {
						const sockets = yield* state.getWebSockets();
						for (const socket of sockets) {
							// A socket that is closing throws; the others still get the message.
							yield* socket.send(message).pipe(Effect.catchDefect(() => Effect.void));
						}
						return sockets.length;
					}),
				close: (message: string) =>
					Effect.gen(function* () {
						for (const socket of yield* state.getWebSockets()) {
							yield* socket.send(message).pipe(
								Effect.andThen(socket.close(1000, "Account deleted")),
								Effect.catchDefect(() => Effect.void)
							);
						}
					}),
				// Tabs send nothing but pings, answered above.
				webSocketMessage: () => Effect.void,
				webSocketClose: (socket: Cloudflare.WebSocket, code: number, reason: string) =>
					// Completes the closing handshake; 1005 and 1006 can't be sent back.
					socket
						.close(code === 1005 || code === 1006 ? 1000 : code, reason)
						.pipe(Effect.catchDefect(() => Effect.void))
			};
		});
	})
);
