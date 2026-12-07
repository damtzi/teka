import { Schema } from "effect";
import { Query } from "effect/ui";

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

// Signing in or out invalidates this tag, so the session query refetches.
export const SessionTag = Query.Tag("session");
