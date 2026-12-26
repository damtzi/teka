import { type FolderId, LinkId, LinkUrl } from "@teka/domain";
import { Effect, Option, Schema } from "effect";
import { ApiClient } from "#lib/api-client.ts";

// Saving a link failed. `message` is shown to the user.
export class SaveLinkFailed extends Schema.TaggedError<SaveLinkFailed>()("SaveLinkFailed", {
	message: Schema.String,
	/** The link is already saved, in the archive: offer to open it there. */
	archivedId: Schema.optionalKey(LinkId)
}) {}

const invalidUrl = new SaveLinkFailed({
	message: "Enter a link starting with http:// or https://."
});

const couldNotSave = new SaveLinkFailed({ message: "Couldn’t save the link. Try again." });

// Saves a link. Fails with `SaveLinkFailed`, or `Unauthorized` when the session ended, such as
// by signing out in another tab.
export const saveLink = Effect.fnUntraced(
	function* (input: {
		readonly url: string;
		readonly title: string;
		readonly folderId: FolderId | null;
	}) {
		// The contract's payload holds a `URL`, so the string is decoded here first, with the same
		// Schema the server checks it with.
		const url = Schema.decodeUnknownOption(LinkUrl)(input.url.trim());
		if (Option.isNone(url)) {
			return yield* invalidUrl;
		}
		const client = yield* ApiClient;
		yield* client.links.save({
			payload: { url: url.value, title: input.title.trim() || null, folderId: input.folderId }
		});
	},
	Effect.catchTags({
		LinkAlreadySaved: ({ linkId, archived }) =>
			Effect.fail(
				archived
					? new SaveLinkFailed({
							message: "You already saved this link. It’s in your archive.",
							archivedId: linkId
						})
					: new SaveLinkFailed({ message: "You already saved this link." })
			),
		// Deleted in another tab while it was chosen here.
		FolderNotFound: () =>
			Effect.fail(new SaveLinkFailed({ message: "That folder was deleted. Choose another." })),
		BadRequestProblem: () => Effect.fail(invalidUrl),
		// The network, a 5xx, or a response that doesn't decode.
		HttpClientError: () => Effect.fail(couldNotSave),
		SchemaError: () => Effect.fail(couldNotSave),
		InternalServerErrorProblem: () => Effect.fail(couldNotSave)
	})
);
