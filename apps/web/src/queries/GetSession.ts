import { Session, SessionTag, SessionUnavailable } from "#domain/Session";
import { Effect, Schema } from "effect";
import { Query } from "effect/ui";
import { Auth } from "../auth/services/Auth.ts";

// Who is signed in, or `null`.
export class GetSession extends Query.Service<GetSession>()("auth/GetSession", {
	success: Schema.NullOr(Session),
	error: SessionUnavailable,
	// Only signing in or out changes it, and both invalidate `SessionTag`.
	staleTime: "5 minutes",
	tags: [SessionTag]
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const auth = yield* Auth;
			return () => auth.getSession;
		})
	);
}
