import { BetterAuth, type BetterAuthProps } from "@alchemy.run/better-auth";
import { CloudflareD1 } from "@alchemy.run/better-auth/CloudflareD1";
import { Authentication, CurrentUser } from "@teka/api";
import { UserId } from "@teka/domain";
import { ALCHEMY_DEV, RuntimeContext } from "alchemy";
import { Context, Effect, Layer } from "effect";
import { HttpApiError } from "effect/http-api";
import { Database } from "./Database.ts";

export const authOptions = {
	basePath: "/api/auth",
	emailAndPassword: { enabled: true },
	// Per client address and path (ADR 0003). Counted in D1, because each Worker instance has its
	// own memory. `window` is in seconds.
	rateLimit: {
		enabled: true,
		storage: "database",
		customRules: {
			"/sign-in/email": { window: 60, max: 5 },
			"/sign-up/email": { window: 60 * 60, max: 5 },
			// Read on every page load and checks no password, so it isn't worth a database write.
			"/get-session": false
		}
	},
	// Cloudflare sets this header itself; a client can send its own `x-forwarded-for`.
	advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } }
} satisfies BetterAuthProps;

// better-auth marks cookies `Secure` (HTTPS only) by itself only when it knows the site's address,
// which a workers.dev deploy doesn't. Local dev is plain HTTP, where Safari drops such cookies.
export const withCookies = (dev: boolean) => ({
	...authOptions,
	advanced: { ...authOptions.advanced, useSecureCookies: !dev }
});

const makeAuth = Effect.gen(function* () {
	const dev = yield* ALCHEMY_DEV.pipe(Effect.orDie);
	return yield* BetterAuth(withCookies(dev));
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
