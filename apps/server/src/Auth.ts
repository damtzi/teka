import { BetterAuth } from "@alchemy.run/better-auth";
import { CloudflareD1 } from "@alchemy.run/better-auth/CloudflareD1";
import { Authentication, CurrentUser } from "@teka/api";
import { UserId } from "@teka/domain";
import { RuntimeContext } from "alchemy";
import { Context, Effect, Layer } from "effect";
import { HttpApiError } from "effect/http-api";
import { Database } from "./Database.ts";

const makeAuth = BetterAuth({
	basePath: "/api/auth",
	emailAndPassword: { enabled: true }
});

export class Auth extends Context.Service<Auth, Effect.Success<typeof makeAuth>>()(
	"@teka/server/Auth"
) {
	static readonly layer = Layer.effect(Auth, makeAuth).pipe(Layer.provide(CloudflareD1(Database)));
}

// Implements the contract's Authentication middleware with the better-auth session cookie.
export const AuthenticationBetterAuth = Layer.effect(
	Authentication,
	Effect.gen(function* () {
		const auth = yield* Auth;
		return (httpEffect) =>
			Effect.gen(function* () {
				// A failed lookup is a server error (500), not a signed-out user.
				const session = yield* auth.getSession().pipe(Effect.orDie);
				if (session === null) {
					return yield* new HttpApiError.Unauthorized();
				}
				return yield* Effect.provideService(httpEffect, CurrentUser, {
					id: UserId.make(session.user.id)
				});
			}).pipe(Effect.provide(RuntimeContext.phantom));
	})
);
