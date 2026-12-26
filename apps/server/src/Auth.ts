import { BetterAuth, type BetterAuthProps } from "@alchemy.run/better-auth";
import { CloudflareD1 } from "@alchemy.run/better-auth/CloudflareD1";
import { Authentication, CurrentUser } from "@teka/api";
import { UserId, UserName } from "@teka/domain";
import { ALCHEMY_DEV, RuntimeContext } from "alchemy";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import { Database } from "./Database.ts";

// A name that isn't one (empty, or too long) is refused at sign-up and when it is changed.
const checkName = async (user: { readonly name?: string | undefined }) => {
	if (user.name === undefined) return;
	const name = Schema.decodeUnknownOption(UserName)(user.name);
	if (Option.isNone(name)) {
		throw new APIError("BAD_REQUEST", { message: "Enter a name of at most 100 characters." });
	}
	return { data: { name: name.value } };
};

export const authOptions = {
	basePath: "/api/auth",
	emailAndPassword: { enabled: true },
	user: { deleteUser: { enabled: true } },
	hooks: {
		// better-auth deletes without a password when the session is less than a day old. Someone else at an
		// open browser has such a session, so the password is always needed (ADR 14).
		before: createAuthMiddleware(async (ctx) => {
			if (ctx.path === "/delete-user" && !ctx.body?.password) {
				throw new APIError("BAD_REQUEST", { message: "Enter your password." });
			}
		})
	},
	databaseHooks: {
		user: {
			create: { before: checkName },
			update: { before: checkName },
			delete: {
				// better-auth deletes the sessions, the login and the user one by one, and D1 can't undo the
				// first when the last fails: nobody could sign in to what is left. Deleting the user first is
				// one statement, and its cascade takes everything else, or nothing (ADR 14).
				before: async (user, ctx) => {
					if (ctx === null) throw new Error("A user can only be deleted through the auth API");
					await ctx.context.adapter.delete({
						model: "user",
						where: [{ field: "id", value: user.id }]
					});
				}
			}
		}
	},
	// Per client address and path (ADR 0003). Counted in D1, because each Worker instance has its
	// own memory. `window` is in seconds.
	rateLimit: {
		enabled: true,
		storage: "database",
		customRules: {
			"/sign-in/email": { window: 60, max: 5 },
			"/sign-up/email": { window: 60 * 60, max: 5 },
			// Checks a password too.
			"/delete-user": { window: 60, max: 5 },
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
