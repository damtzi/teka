import { Api, CurrentUser } from "@teka/api";
import { Links, type LinkView, Notes } from "@teka/domain";
import * as Http from "alchemy/Http";
import { Effect, Layer } from "effect";
import { HttpApiBuilder, HttpApiMiddleware } from "effect/http-api";
import { AuthenticationBetterAuth } from "./Auth.ts";

const LinksHandlers = HttpApiBuilder.group(Api, "links", (handlers) =>
	Effect.gen(function* () {
		const links = yield* Links;
		const page = Effect.fnUntraced(function* (
			view: LinkView,
			query: { readonly cursor?: string; readonly limit?: number }
		) {
			const user = yield* CurrentUser;
			return yield* links.list({
				userId: user.id,
				view,
				cursor: query.cursor ?? null,
				limit: query.limit ?? 50
			});
		});
		return handlers.handleAll({
			save: ({ payload }) =>
				Effect.gen(function* () {
					const user = yield* CurrentUser;
					return yield* links.save({
						userId: user.id,
						url: payload.url,
						title: payload.title ?? null
					});
				}),
			list: ({ query }) => page("home", query),
			favorites: ({ query }) => page("favorites", query),
			archived: ({ query }) => page("archived", query),
			get: ({ params }) =>
				Effect.gen(function* () {
					const user = yield* CurrentUser;
					return yield* links.get({ userId: user.id, id: params.id });
				}),
			update: ({ params, payload }) =>
				Effect.gen(function* () {
					const user = yield* CurrentUser;
					return yield* links.update({ userId: user.id, id: params.id, changes: payload });
				}),
			content: ({ params }) =>
				Effect.gen(function* () {
					const user = yield* CurrentUser;
					return yield* links.content({ userId: user.id, id: params.id });
				}),
			refetch: ({ params }) =>
				Effect.gen(function* () {
					const user = yield* CurrentUser;
					return yield* links.refetch({ userId: user.id, id: params.id });
				})
		});
	})
);

const NotesHandlers = HttpApiBuilder.group(Api, "notes", (handlers) =>
	Effect.gen(function* () {
		const notes = yield* Notes;
		return handlers.handleAll({
			list: ({ query }) =>
				Effect.gen(function* () {
					const user = yield* CurrentUser;
					return yield* notes.list({
						userId: user.id,
						linkId: query.link ?? null,
						cursor: query.cursor ?? null,
						limit: query.limit ?? 50
					});
				}),
			add: ({ payload }) =>
				Effect.gen(function* () {
					const user = yield* CurrentUser;
					return yield* notes.add({ userId: user.id, note: payload });
				}),
			edit: ({ params, payload }) =>
				Effect.gen(function* () {
					const user = yield* CurrentUser;
					return yield* notes.edit({ userId: user.id, id: params.id, text: payload.text });
				}),
			remove: ({ params }) =>
				Effect.gen(function* () {
					const user = yield* CurrentUser;
					return yield* notes.remove({ userId: user.id, id: params.id });
				})
		});
	})
);

// The whole `/api` HttpApi. Needs `Links`, `Notes` and better-auth's `Auth` from the Worker.
export const ApiLive = HttpApiBuilder.layer(Api).pipe(
	Layer.provide(
		Layer.mergeAll(LinksHandlers, NotesHandlers).pipe(
			Layer.provideMerge([AuthenticationBetterAuth, HttpApiMiddleware.layerProblemDetails()])
		)
	),
	Layer.provide(Http.Platform)
);
