import { SessionTag } from "#domain/Session";
import { Effect, Layer, Redacted, Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Auth } from "../services/Auth.ts";

const Mode = Schema.Literals(["signIn", "signUp"]);
const Secret = Schema.Redacted(Schema.String);

export const AuthFormMessage = UiSchema.TaggedEnum({
	ClickedSwitchMode: {},
	UpdatedName: { name: Schema.String },
	UpdatedEmail: { email: Schema.String },
	UpdatedPassword: { password: Secret },
	SubmittedForm: {},
	SucceededAuthenticate: {},
	FailedAuthenticate: { message: Schema.String }
});

// Signs in or up. Either way the session query refetches, and the root swaps this form for
// the library once it holds a user.
class Authenticate extends Command.Service<Authenticate>()("auth/Authenticate", {
	args: { mode: Mode, name: Schema.String, email: Schema.String, password: Secret },
	success: AuthFormMessage,
	invalidates: () => [SessionTag]
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const auth = yield* Auth;
			return ({ mode, name, email, password }) =>
				(mode === "signUp"
					? auth.signUp({ name, email, password })
					: auth.signIn({ email, password })
				).pipe(
					Effect.match({
						onSuccess: () => AuthFormMessage.SucceededAuthenticate(),
						onFailure: ({ message }) => AuthFormMessage.FailedAuthenticate({ message })
					})
				);
		})
	);
}

export const AuthFormNoDeps = Html.component({
	name: "AuthForm",
	// The password is `Redacted`, so devtools and the message log show `<redacted>`.
	model: Schema.Struct({
		mode: Mode,
		name: Schema.String,
		email: Schema.String,
		password: Secret,
		error: Schema.NullOr(Schema.String),
		submitting: Schema.Boolean
	}),
	message: AuthFormMessage
}).make({
	init: () => ({
		mode: "signIn" as const,
		name: "",
		email: "",
		password: Redacted.make(""),
		error: null,
		submitting: false
	}),
	update: {
		ClickedSwitchMode: ($) =>
			$.evolve({ mode: (mode) => (mode === "signIn" ? "signUp" : "signIn"), error: null }),
		UpdatedName: ($, { name }) => $.evolve({ name }),
		UpdatedEmail: ($, { email }) => $.evolve({ email }),
		UpdatedPassword: ($, { password }) => $.evolve({ password }),
		// The browser checks the fields first (`required`, `type="email"`, `minlength`).
		SubmittedForm: ($) => {
			const { mode, name, email, password, submitting } = $.model;
			return submitting
				? $.model
				: $.evolve({ error: null, submitting: true }).run(
						Authenticate.make({ mode, name, email, password })
					);
		},
		SucceededAuthenticate: ($) => $.evolve({ submitting: false }),
		FailedAuthenticate: ($, { message }) => $.evolve({ error: message, submitting: false })
	},
	view: (h, model) => {
		const signUp = model.mode === "signUp";
		return h.section(
			h.h1(signUp ? "Create an account" : "Sign in"),
			h.form.on("submit", AuthFormMessage.SubmittedForm()).children(
				signUp &&
					h.label(
						"Name ",
						h.input
							.attrs({ name: "name", autocomplete: "name", required: "" })
							.value(model.name)
							.disabled(model.submitting)
							.on("input", ({ value }) => AuthFormMessage.UpdatedName({ name: value }))
					),
				h.label(
					"Email ",
					h.input
						.attrs({ name: "email", type: "email", autocomplete: "email", required: "" })
						.value(model.email)
						.disabled(model.submitting)
						.on("input", ({ value }) => AuthFormMessage.UpdatedEmail({ email: value }))
				),
				h.label(
					"Password ",
					h.input
						.attrs({
							name: "password",
							type: "password",
							autocomplete: signUp ? "new-password" : "current-password",
							// better-auth's default minimum.
							minlength: "8",
							required: ""
						})
						.value(Redacted.value(model.password))
						.disabled(model.submitting)
						.on("input", ({ value }) =>
							AuthFormMessage.UpdatedPassword({ password: Redacted.make(value) })
						)
				),
				model.error && h.p.attr("role", "alert").children(model.error),
				h.button
					.attr("type", "submit")
					.disabled(model.submitting)
					.children(signUp ? "Create account" : "Sign in")
			),
			h.button
				.attr("type", "button")
				.on("click", AuthFormMessage.ClickedSwitchMode())
				.children(signUp ? "I have an account" : "Create an account")
		);
	}
});

export const AuthForm = AuthFormNoDeps.pipe(
	Component.provide(Authenticate.layer.pipe(Layer.provide(Auth.layerHttp)))
);
