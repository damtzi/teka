import { Api, CurrentUser } from "@teka/api";
import { Folders, Links, type LinkView, Notes, Search, Tags } from "@teka/domain";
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
						title: payload.title ?? null,
						folderId: payload.folderId ?? null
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
			remove: ({ params }) =>
				Effect.gen(function* () {
					const user = yield* CurrentUser;
					return yield* links.remove({ userId: user.id, id: params.id });
				}),
			tag: ({ params, payload }) =>
				Effect.gen(function* () {
					const user = yield* CurrentUser;
					return yield* links.tag({ userId: user.id, id: params.id, name: payload.name });
				}),
			untag: ({ params }) =>
				Effect.gen(function* () {
					const user = yield* CurrentUser;
					return yield* links.untag({ userId: user.id, ...params });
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

const FoldersHandlers = HttpApiBuilder.group(Api, "folders", (handlers) =>
	Effect.gen(function* () {
		const folders = yield* Folders;
		const links = yield* Links;
		return handlers.handleAll({
			list: () =>
				Effect.gen(function* () {
					const user = yield* CurrentUser;
					return yield* folders.list(user.id);
				}),
			create: ({ payload }) =>
				Effect.gen(function* () {
					const user = yield* CurrentUser;
					return yield* folders.create({ userId: user.id, name: payload.name });
				}),
			rename: ({ params, payload }) =>
				Effect.gen(function* () {
					const user = yield* CurrentUser;
					return yield* folders.rename({ userId: user.id, id: params.id, name: payload.name });
				}),
			remove: ({ params }) =>
				Effect.gen(function* () {
					const user = yield* CurrentUser;
					return yield* folders.remove({ userId: user.id, id: params.id });
				}),
			links: ({ params, query }) =>
				Effect.gen(function* () {
					const user = yield* CurrentUser;
					return yield* links.listFolder({
						userId: user.id,
						folderId: params.id,
						cursor: query.cursor ?? null,
						limit: query.limit ?? 50
					});
				})
		});
	})
);

const TagsHandlers = HttpApiBuilder.group(Api, "tags", (handlers) =>
	Effect.gen(function* () {
		const tags = yield* Tags;
		const links = yield* Links;
		return handlers.handleAll({
			list: () =>
				Effect.gen(function* () {
					const user = yield* CurrentUser;
					return yield* tags.list(user.id);
				}),
			create: ({ payload }) =>
				Effect.gen(function* () {
					const user = yield* CurrentUser;
					return yield* tags.create({ userId: user.id, name: payload.name });
				}),
			rename: ({ params, payload }) =>
				Effect.gen(function* () {
					const user = yield* CurrentUser;
					return yield* tags.rename({ userId: user.id, id: params.id, name: payload.name });
				}),
			remove: ({ params }) =>
				Effect.gen(function* () {
					const user = yield* CurrentUser;
					return yield* tags.remove({ userId: user.id, id: params.id });
				}),
			links: ({ params, query }) =>
				Effect.gen(function* () {
					const user = yield* CurrentUser;
					return yield* links.listTag({
						userId: user.id,
						tagId: params.id,
						cursor: query.cursor ?? null,
						limit: query.limit ?? 50
					});
				})
		});
	})
);

const SearchHandlers = HttpApiBuilder.group(Api, "search", (handlers) =>
	Effect.gen(function* () {
		const search = yield* Search;
		return handlers.handleAll({
			search: ({ query }) =>
				Effect.gen(function* () {
					const user = yield* CurrentUser;
					return yield* search.search({ userId: user.id, text: query.q });
				})
		});
	})
);

// The whole `/api` HttpApi. Needs the domain services and better-auth's `Auth` from the Worker.
export const ApiLive = HttpApiBuilder.layer(Api).pipe(
	Layer.provide(
		Layer.mergeAll(
			LinksHandlers,
			NotesHandlers,
			FoldersHandlers,
			TagsHandlers,
			SearchHandlers
		).pipe(Layer.provideMerge([AuthenticationBetterAuth, HttpApiMiddleware.layerProblemDetails()]))
	),
	Layer.provide(Http.Platform)
);
