import * as Cloudflare from "@alchemy.run/cloudflare";
import * as SQL from "@alchemy.run/cloudflare/D1/SQL";
import { AccountDeleted, LiveMessage, livePath } from "@teka/api";
import { RuntimeContext } from "alchemy";
import { Duration, Effect, Layer, Option, Schema, Stream } from "effect";
import { FetchHttpClient, HttpRouter, HttpServerRequest } from "effect/http";
import { deleteAccount } from "./DeleteAccount.ts";
import { Auth } from "./Auth.ts";
import { Database } from "./Database.ts";
import { decodeMessage, fetchLink, giveUp } from "./FetchLinks.ts";
import { FetchQueue } from "./FetchQueue.ts";
import { FoldersD1 } from "./FoldersD1.ts";
import { ApiLive } from "./Http.ts";
import { LinkContentStore } from "./LinkContentStore.ts";
import { LinksD1 } from "./LinksD1.ts";
import { connectLive } from "./LiveSocket.ts";
import { LiveUpdates } from "./LiveUpdates.ts";
import { LiveUpdatesObject, LiveUpdatesObjectLive } from "./LiveUpdatesObject.ts";
import { NotesD1 } from "./NotesD1.ts";
import { FetchLinksDeadLetters, FetchLinksQueue } from "./Queues.ts";
import { SearchD1 } from "./SearchD1.ts";
import { TagsD1 } from "./TagsD1.ts";

export default class Worker extends Cloudflare.Worker<Worker>()(
	"Worker",
	{
		main: import.meta.url,
		compatibility: { flags: ["nodejs_compat"] },
		// The web app's build (ADR 0002). `/api/*` always reaches the Worker; any other path
		// that matches no file gets `index.html`, so the SPA handles it.
		assets: {
			directory: "../web/dist",
			notFoundHandling: "single-page-application",
			runWorkerFirst: ["/api/*"]
		}
	},
	Effect.gen(function* () {
		const auth = yield* Auth;
		const d1 = yield* Cloudflare.D1.QueryDatabase(Database);
		const fetchLinks = yield* FetchLinksQueue;
		const deadLetters = yield* FetchLinksDeadLetters;
		const queue = yield* Cloudflare.Queues.WriteQueue(fetchLinks);
		const liveObjects = yield* LiveUpdatesObject;

		const Sql = SQL.D1Layer(d1);
		const Store = LinkContentStore.layer.pipe(Layer.provide(Sql));
		// Sending can fail (the queue is down): the link stays `pending` and Retry recovers it.
		const Queue = Layer.succeed(FetchQueue, {
			send: (linkId) =>
				queue.send({ linkId }).pipe(
					Effect.catch((error) => Effect.logError("Couldn't queue a link", linkId, error)),
					Effect.provide(RuntimeContext.phantom)
				)
		});

		// Each user's open tabs live in a Durable Object named by the user id (ADR 9).
		const Live = Layer.succeed(
			LiveUpdates,
			LiveUpdates.make((userId, message) =>
				liveObjects
					.getByName(userId)
					.broadcast(message)
					.pipe(Effect.provide(RuntimeContext.phantom))
			)
		);

		// Built once when the Worker starts; each request then runs through it.
		const api = yield* HttpRouter.toHttpEffect(
			ApiLive.pipe(
				Layer.provide(
					Layer.mergeAll(LinksD1, NotesD1, FoldersD1, TagsD1, SearchD1).pipe(
						Layer.provide([Sql, Store, Queue, Live])
					)
				),
				Layer.provide(Layer.succeed(Auth, auth))
			)
		);

		const Consumer = Layer.mergeAll(Sql, Store, Live, FetchHttpClient.layer);

		// One link per invocation, so each gets the whole CPU budget and its own retries. A
		// `Transient` failure, or running out of CPU, retries the message: three times, 30 seconds
		// apart, then the dead letters.
		yield* Cloudflare.Queues.consumeQueueMessages(
			fetchLinks,
			{
				batchSize: 1,
				maxRetries: 3,
				retryDelay: Duration.seconds(30),
				deadLetterQueue: deadLetters
			},
			(messages) =>
				Stream.runForEach(messages, (message) =>
					Option.match(decodeMessage(message.body), {
						onNone: () => Effect.logError("Dropped a malformed message", message.body),
						onSome: ({ linkId }) => fetchLink(linkId)
					})
				).pipe(Effect.provide(Consumer))
		);

		yield* Cloudflare.Queues.consumeQueueMessages(deadLetters, (messages) =>
			Stream.runForEach(messages, (message) =>
				Option.match(decodeMessage(message.body), {
					onNone: () => Effect.void,
					onSome: ({ linkId }) => giveUp(linkId)
				})
			).pipe(Effect.provide(Consumer))
		);

		return {
			fetch: Effect.gen(function* () {
				const request = yield* HttpServerRequest.HttpServerRequest;
				const pathname = request.url.split("?")[0];
				if (pathname === "/api/auth/delete-user") {
					return yield* deleteAccount(auth.getSession(), auth.fetch, (userId) =>
						liveObjects
							.getByName(userId)
							.close(Schema.encodeSync(LiveMessage)(new AccountDeleted()))
					);
				}
				if (pathname === "/api/auth" || pathname?.startsWith("/api/auth/")) {
					return yield* auth.fetch;
				}
				if (pathname === livePath) {
					return yield* connectLive(auth.getSession(), (userId, upgrade) =>
						liveObjects.getByName(userId).fetch(upgrade)
					);
				}
				return yield* api;
			})
		};
	}).pipe(
		Effect.provide([
			LiveUpdatesObjectLive,
			Auth.layer,
			Cloudflare.D1.QueryDatabaseBinding,
			Cloudflare.Queues.WriteQueueBinding,
			Cloudflare.Queues.EventSourceLive
		])
	)
) {}
