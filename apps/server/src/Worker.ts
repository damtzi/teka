import * as Cloudflare from "@alchemy.run/cloudflare";
import { Effect } from "effect";
import { HttpServerRequest, HttpServerResponse } from "effect/http";
import { Auth } from "./Auth.ts";

export default class Worker extends Cloudflare.Worker<Worker>()(
	"Worker",
	{ main: import.meta.url, compatibility: { flags: ["nodejs_compat"] } },
	Effect.gen(function* () {
		const auth = yield* Auth;
		return {
			fetch: Effect.gen(function* () {
				const request = yield* HttpServerRequest.HttpServerRequest;
				const pathname = request.url.split("?")[0];
				if (pathname === "/api/auth" || pathname?.startsWith("/api/auth/")) {
					return yield* auth.fetch;
				}
				return HttpServerResponse.text("Teka server");
			})
		};
	}).pipe(Effect.provide(Auth.layer))
) {}
