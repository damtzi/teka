import { UserId } from "@teka/domain";
import { Effect } from "effect";
import { HttpServerRequest, HttpServerResponse, type HttpServerError } from "effect/http";

// `GET /api/live`: the web app's WebSocket (ADR 9). The Worker checks who is asking before the
// request reaches a Durable Object, and picks the object from the session, never from the request.

/**
 * Whether a WebSocket upgrade comes from Teka's own pages. Browsers send cookies on a WebSocket
 * opened by any site, so without this another site could listen to a signed-in user's changes
 * (cross-site WebSocket hijacking). Browsers always set `Origin` on WebSockets and pages can't
 * change it.
 */
export const isSameOrigin = (headers: Readonly<Record<string, string | undefined>>) => {
	const origin = headers["origin"];
	const host = headers["host"];
	if (origin === undefined || host === undefined) return false;
	try {
		return new URL(origin).host === host;
	} catch {
		return false;
	}
};

/**
 * Checks the upgrade and forwards it to the user's Durable Object. `session` resolves the
 * better-auth session from the request's cookie; `forward` hands the request to the user's object.
 * Answers 426 when it is not an upgrade, 403 from another origin, 401 without a session.
 */
export const connectLive = <R1, R2>(
	session: Effect.Effect<{ readonly user: { readonly id: string } } | null, unknown, R1>,
	forward: (
		userId: UserId,
		request: HttpServerRequest.HttpServerRequest
	) => Effect.Effect<HttpServerResponse.HttpServerResponse, HttpServerError.HttpServerError, R2>
) =>
	Effect.gen(function* () {
		const request = yield* HttpServerRequest.HttpServerRequest;
		if (request.headers["upgrade"]?.toLowerCase() !== "websocket") {
			return HttpServerResponse.empty({ status: 426 });
		}
		if (!isSameOrigin(request.headers)) {
			return HttpServerResponse.empty({ status: 403 });
		}
		// A failed lookup is a server error (500), not a signed-out user.
		const current = yield* session.pipe(Effect.orDie);
		if (current === null) {
			return HttpServerResponse.empty({ status: 401 });
		}
		return yield* forward(UserId.make(current.user.id), request);
	});
