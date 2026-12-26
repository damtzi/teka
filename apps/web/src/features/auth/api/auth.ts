import { Context, Effect, Layer, Redacted, Schema } from "effect";
import { HttpApiError } from "effect/http-api";
import type { UserName } from "@teka/domain";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

// The part of better-auth's `{ user, session }` the app shows.
export const Session = Schema.Struct({
	user: Schema.Struct({ id: Schema.String, email: Schema.String, name: Schema.String })
});
export type Session = typeof Session.Type;

// better-auth refused a sign-in or sign-up, such as a wrong password or a taken email.
// `message` is shown to the user.
export class AuthRejected extends Schema.TaggedError<AuthRejected>()("AuthRejected", {
	message: Schema.String
}) {}

// The session couldn't be loaded, such as when the network or the Worker is down.
export class SessionUnavailable extends Schema.TaggedError<SessionUnavailable>()(
	"SessionUnavailable",
	{}
) {}

// The body better-auth sends with a 4xx, such as
// `{ "code": "INVALID_EMAIL_OR_PASSWORD", "message": "Invalid email or password" }`.
const BetterAuthError = Schema.Struct({
	message: Schema.String,
	code: Schema.optionalKey(Schema.String)
});

/** The password typed to delete the account is not the user's. */
export class WrongPassword extends Schema.TaggedError<WrongPassword>()("WrongPassword", {}) {}

/** Five passwords in a minute (ADR 14). */
export class TooManyTries extends Schema.TaggedError<TooManyTries>()("TooManyTries", {}) {}

/** The account couldn't be changed or deleted, such as when the network or the Worker is down. */
export class AccountUnavailable extends Schema.TaggedError<AccountUnavailable>()(
	"AccountUnavailable",
	{}
) {}

// better-auth's email and password endpoints under `/api/auth` (ADR 0003). The browser keeps
// the session cookie, so nothing here handles it.
export class Auth extends Context.Service<
	Auth,
	{
		readonly getSession: Effect.Effect<Session | null, SessionUnavailable>;
		readonly signIn: (input: {
			readonly email: string;
			readonly password: Redacted.Redacted<string>;
		}) => Effect.Effect<void, AuthRejected>;
		readonly signUp: (input: {
			readonly name: string;
			readonly email: string;
			readonly password: Redacted.Redacted<string>;
		}) => Effect.Effect<void, AuthRejected>;
		readonly signOut: Effect.Effect<void>;
		/** Changes the user's name. */
		readonly rename: (
			name: UserName
		) => Effect.Effect<void, AccountUnavailable | HttpApiError.Unauthorized>;
		/** Deletes the account and everything in it. */
		readonly deleteAccount: (
			password: Redacted.Redacted<string>
		) => Effect.Effect<
			void,
			WrongPassword | TooManyTries | AccountUnavailable | HttpApiError.Unauthorized
		>;
	}
>()("@teka/web/auth") {
	static readonly layerHttp = Layer.effect(
		Auth,
		Effect.gen(function* () {
			const client = (yield* HttpClient.HttpClient).pipe(
				HttpClient.mapRequestInput(HttpClientRequest.prependUrl("/api/auth"))
			);

			// A 4xx is a rejection with better-auth's message. Anything else that goes wrong (the
			// network, a 5xx, a body that doesn't decode) gets a generic one, so the form can still
			// show it and the user can try again.
			const submit = Effect.fnUntraced(
				function* (path: string, body: Record<string, string>) {
					const response = yield* HttpClientRequest.post(path).pipe(
						HttpClientRequest.bodyJsonUnsafe(body),
						client.execute
					);
					if (response.status >= 400 && response.status < 500) {
						const { message } = yield* HttpClientResponse.schemaBodyJson(BetterAuthError)(response);
						return yield* new AuthRejected({ message });
					}
					yield* HttpClientResponse.filterStatusOk(response);
				},
				Effect.catchTag(["HttpClientError", "SchemaError"], () =>
					Effect.fail(new AuthRejected({ message: "Something went wrong. Try again." }))
				)
			);

			// For a signed-in user. Without a session it fails as the API does, which shows the sign-in page
			// (`router.tsx`).
			const change = Effect.fnUntraced(
				function* (path: string, body: Record<string, string>) {
					const response = yield* HttpClientRequest.post(path).pipe(
						HttpClientRequest.bodyJsonUnsafe(body),
						client.execute
					);
					if (response.status === 401) return yield* new HttpApiError.Unauthorized();
					if (response.status === 429) return yield* new TooManyTries();
					if (response.status === 400) {
						const { code } = yield* HttpClientResponse.schemaBodyJson(BetterAuthError)(response);
						if (code === "INVALID_PASSWORD") return yield* new WrongPassword();
					}
					yield* HttpClientResponse.filterStatusOk(response);
				},
				Effect.catchTag(["HttpClientError", "SchemaError"], () =>
					Effect.fail(new AccountUnavailable())
				)
			);

			// `null` when signed out.
			const getSession = client.get("/get-session").pipe(
				Effect.flatMap(HttpClientResponse.filterStatusOk),
				Effect.flatMap(HttpClientResponse.schemaBodyJson(Schema.NullOr(Session))),
				Effect.mapError(() => new SessionUnavailable())
			);

			return Auth.of({
				getSession,
				signIn: ({ email, password }) =>
					submit("/sign-in/email", { email, password: Redacted.value(password) }),
				signUp: ({ name, email, password }) =>
					submit("/sign-up/email", { name, email, password: Redacted.value(password) }),
				// The session refetch afterwards shows the outcome: still signed in, signed out, or
				// unreachable.
				signOut: submit("/sign-out", {}).pipe(Effect.ignore),
				rename: (name) =>
					change("/update-user", { name }).pipe(
						Effect.catchTag(["WrongPassword", "TooManyTries"], () =>
							Effect.fail(new AccountUnavailable())
						)
					),
				deleteAccount: (password) => change("/delete-user", { password: Redacted.value(password) })
			});
		})
	);
}
