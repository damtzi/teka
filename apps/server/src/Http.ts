import { Api, CurrentUser } from "@teka/api";
import { Links } from "@teka/domain";
import * as Http from "alchemy/Http";
import { Effect, Layer } from "effect";
import { HttpApiBuilder, HttpApiMiddleware } from "effect/http-api";
import { AuthenticationBetterAuth } from "./Auth.ts";

const LinksHandlers = HttpApiBuilder.group(Api, "links", (handlers) =>
	Effect.gen(function* () {
		const links = yield* Links;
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
			list: ({ query }) =>
				Effect.gen(function* () {
					const user = yield* CurrentUser;
					return yield* links.list({
						userId: user.id,
						cursor: query.cursor ?? null,
						limit: query.limit ?? 50
					});
				}),
			get: ({ params }) =>
				Effect.gen(function* () {
					const user = yield* CurrentUser;
					return yield* links.get({ userId: user.id, id: params.id });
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

// The whole `/api` HttpApi. Needs `Links` and better-auth's `Auth` from the Worker.
export const ApiLive = HttpApiBuilder.layer(Api).pipe(
	Layer.provide(
		LinksHandlers.pipe(
			Layer.provideMerge([AuthenticationBetterAuth, HttpApiMiddleware.layerProblemDetails()])
		)
	),
	Layer.provide(Http.Platform)
);
