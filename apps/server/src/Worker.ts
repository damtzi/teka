import * as Cloudflare from "@alchemy.run/cloudflare";
import * as SQL from "@alchemy.run/cloudflare/D1/SQL";
import { Effect, Layer } from "effect";
import { HttpRouter, HttpServerRequest } from "effect/http";
import { Auth } from "./Auth.ts";
import { Database } from "./Database.ts";
import { ApiLive } from "./Http.ts";
import { LinksD1 } from "./LinksD1.ts";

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

		// Built once when the Worker starts; each request then runs through it.
		const api = yield* HttpRouter.toHttpEffect(
			ApiLive.pipe(
				Layer.provide(LinksD1.pipe(Layer.provide(SQL.D1Layer(d1)))),
				Layer.provide(Layer.succeed(Auth, auth))
			)
		);

		return {
			fetch: Effect.gen(function* () {
				const request = yield* HttpServerRequest.HttpServerRequest;
				const pathname = request.url.split("?")[0];
				if (pathname === "/api/auth" || pathname?.startsWith("/api/auth/")) {
					return yield* auth.fetch;
				}
				return yield* api;
			})
		};
	}).pipe(Effect.provide([Auth.layer, Cloudflare.D1.QueryDatabaseBinding]))
) {}
