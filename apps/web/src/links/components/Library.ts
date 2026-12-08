import { SessionTag } from "#domain/Session";
import { ListLinks } from "#queries/ListLinks";
import { LinkUrl } from "@teka/domain";
import { Effect, Layer, Option, Predicate, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { ApiClient } from "../../api/ApiClient.ts";

export const LibraryMessage = UiSchema.TaggedEnum({
	UpdatedUrl: { url: Schema.String },
	UpdatedTitle: { title: Schema.String },
	SubmittedCaptureForm: {},
	SucceededSaveLink: {},
	FailedSaveLink: { message: Schema.String },
	ClickedLoadMore: {},
	ClickedRetry: {},
	// The API answered 401: the session ended, such as by signing out in another tab.
	LostSession: {}
});

const failed = (message: string) => LibraryMessage.FailedSaveLink({ message });
const invalidUrl = failed("Enter a link starting with http:// or https://.");

// Saves a link and returns this component's messages, the API's typed failures included.
export class SaveLink extends Command.Service<SaveLink>()("links/SaveLink", {
	args: { url: Schema.String, title: Schema.String },
	success: LibraryMessage
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const client = yield* ApiClient;
			return ({ url, title }) =>
				// The contract's payload holds a `URL`, so the string is decoded here first, with the
				// same Schema the server checks it with.
				Option.match(Schema.decodeUnknownOption(LinkUrl)(url.trim()), {
					onNone: () => Effect.succeed(invalidUrl),
					onSome: (parsed) =>
						client.links.save({ payload: { url: parsed, title: title.trim() || null } }).pipe(
							Effect.as(LibraryMessage.SucceededSaveLink()),
							Effect.catchTags({
								LinkAlreadySaved: () => Effect.succeed(failed("You already saved this link.")),
								BadRequestProblem: () => Effect.succeed(invalidUrl),
								Unauthorized: () => Effect.succeed(LibraryMessage.LostSession())
							}),
							// The network, a 5xx, or a response that doesn't decode.
							Effect.catch(() => Effect.succeed(failed("Couldn’t save the link. Try again.")))
						)
				});
		})
	);
}

// Refetches the session; a signed-out one puts the sign-in form back.
class CheckSession extends Command.Service<CheckSession>()("links/CheckSession", {
	invalidates: () => [SessionTag]
}) {
	static readonly layer = this.toLayer(Effect.succeed(() => Effect.void));
}

export const LibraryNoDeps = Html.component({
	name: "Library",
	props: Schema.Struct({ userId: Schema.String }),
	// The form's drafts only. The links and the next cursor live in the `links` query.
	model: Schema.Struct({
		url: Schema.String,
		title: Schema.String,
		error: Schema.NullOr(Schema.String),
		saving: Schema.Boolean
	}),
	message: LibraryMessage,
	queries: {
		links: {
			query: ListLinks,
			args: ({ props }) => ({ userId: props.userId }),
			// A 401 shows up as the query's error, or as `more`'s when it came from "Load more".
			onChange: (result) =>
				Option.exists(AsyncResult.error(result), (error) =>
					Predicate.isTagged(error, "Unauthorized")
				) ||
				(AsyncResult.isSuccess(result) &&
					Predicate.isTagged(result.value.more, "Failed") &&
					Predicate.isTagged(result.value.more.error, "Unauthorized"))
					? LibraryMessage.LostSession()
					: undefined
		}
	}
}).make({
	init: () => ({ url: "", title: "", error: null, saving: false }),
	update: {
		UpdatedUrl: ($, { url }) => $.evolve({ url }),
		UpdatedTitle: ($, { title }) => $.evolve({ title }),
		SubmittedCaptureForm: ($) => {
			const { url, title, saving } = $.model;
			return saving
				? $.model
				: $.evolve({ error: null, saving: true }).run(SaveLink.make({ url, title }));
		},
		// A new link goes on top, so the cursors of the pages after the first are stale: keep
		// the first page only, and refetch it.
		SucceededSaveLink: ($) => $.evolve({ url: "", title: "", saving: false }).reset("links"),
		FailedSaveLink: ($, { message }) => $.evolve({ error: message, saving: false }),
		ClickedLoadMore: ($) => $.loadMore("links"),
		ClickedRetry: ($) => $.reset("links"),
		LostSession: ($) => $.evolve({ saving: false }).run(CheckSession.make())
	},
	view: (h, model) =>
		h.section(
			h.form.on("submit", LibraryMessage.SubmittedCaptureForm()).children(
				h.h2("Save a link"),
				h.label(
					"URL ",
					h.input
						.attrs({ name: "url", type: "url", required: "" })
						.value(model.url)
						.disabled(model.saving)
						.on("input", ({ value }) => LibraryMessage.UpdatedUrl({ url: value }))
				),
				h.label(
					"Title (optional) ",
					h.input
						.attrs({ name: "title" })
						.value(model.title)
						.disabled(model.saving)
						.on("input", ({ value }) => LibraryMessage.UpdatedTitle({ title: value }))
				),
				model.error && h.p.attr("role", "alert").children(model.error),
				h.button.attr("type", "submit").disabled(model.saving).children("Save")
			),
			h.h2("Your links"),
			AsyncResult.match(h.queries.links, {
				onInitial: () => h.p("Loading…"),
				onFailure: () =>
					h.p
						.attr("role", "alert")
						.children(
							"Couldn’t load your links. ",
							h.button.on("click", LibraryMessage.ClickedRetry()).children("Try again")
						),
				onSuccess: ({ value: { items, more } }) =>
					h.div(
						items.length === 0
							? h.p("No links yet.")
							: h.ul(
									items.map((link) =>
										h.li.key(link.id).children(
											h.a
												.attrs({
													href: link.url.href,
													target: "_blank",
													rel: "noopener noreferrer"
												})
												.children(link.title ?? link.url.href),
											link.title === null ? null : ` · ${link.url.hostname}`
										)
									)
								),
						Predicate.isTagged(more, "Failed") &&
							h.p.attr("role", "alert").children("Couldn’t load more links."),
						!Predicate.isTagged(more, "End") &&
							h.button
								.disabled(Predicate.isTagged(more, "Loading"))
								.on("click", LibraryMessage.ClickedLoadMore())
								.children(Predicate.isTagged(more, "Loading") ? "Loading…" : "Load more")
					)
			})
		)
});

export const Library = LibraryNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(ListLinks.layer, SaveLink.layer, CheckSession.layer).pipe(
			Layer.provide(ApiClient.layer)
		)
	)
);
