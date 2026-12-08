import { SessionTag } from "#domain/Session";
import { GetSession } from "#queries/GetSession";
import { Effect, Layer, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { AuthForm } from "./auth/components/AuthForm.ts";
import { Auth } from "./auth/services/Auth.ts";
import { Library } from "./links/components/Library.ts";

export const AppMessage = UiSchema.TaggedEnum({ ClickedSignOut: {} });

// No `success`: the session query refetches and shows the sign-in form.
class SignOut extends Command.Service<SignOut>()("auth/SignOut", {
	invalidates: () => [SessionTag]
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const auth = yield* Auth;
			return () => auth.signOut;
		})
	);
}

// The root shows the sign-in form or the library, from who is signed in.
export const App = Html.component({
	name: "App",
	model: Schema.Struct({}),
	message: AppMessage,
	queries: { session: { query: GetSession, args: () => ({}) } }
})
	.make({
		init: () => ({}),
		update: { ClickedSignOut: ($) => $.run(SignOut.make()) },
		view: (h) =>
			h.main(
				AsyncResult.match(h.queries.session, {
					onInitial: () => h.p("Loading…"),
					onFailure: () =>
						h.p.attr("role", "alert").children("Couldn’t reach Teka. Reload to try again."),
					onSuccess: ({ value: session }) =>
						session === null
							? AuthForm(h, {})
							: h.div(
									h.header(
										h.p(`Signed in as ${session.user.email}`),
										h.button
											.disabled(h.isRunning(SignOut))
											.on("click", AppMessage.ClickedSignOut())
											.children("Sign out")
									),
									// Keyed by user, so another account starts with an empty form.
									Library(h, { key: session.user.id, props: { userId: session.user.id } })
								)
				})
			)
	})
	.pipe(
		Component.provide(
			Layer.mergeAll(GetSession.layer, SignOut.layer).pipe(Layer.provide(Auth.layerHttp))
		)
	);
