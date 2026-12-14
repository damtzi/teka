import { LinkUrl } from "@teka/domain";
import { Effect, Option, Schema } from "effect";
import { ApiClient } from "../api/api-client.ts";

// Saving a link failed. `message` is shown to the user.
export class SaveLinkFailed extends Schema.TaggedError<SaveLinkFailed>()("SaveLinkFailed", {
	message: Schema.String
}) {}

const invalidUrl = new SaveLinkFailed({
	message: "Enter a link starting with http:// or https://."
});

const couldNotSave = new SaveLinkFailed({ message: "Couldn’t save the link. Try again." });

// Saves a link. Fails with `SaveLinkFailed`, or `Unauthorized` when the session ended, such as
// by signing out in another tab.
export const saveLink = Effect.fnUntraced(
	function* (input: { readonly url: string; readonly title: string }) {
		// The contract's payload holds a `URL`, so the string is decoded here first, with the same
		// Schema the server checks it with.
		const url = Schema.decodeUnknownOption(LinkUrl)(input.url.trim());
		if (Option.isNone(url)) {
			return yield* invalidUrl;
		}
		const client = yield* ApiClient;
		yield* client.links.save({ payload: { url: url.value, title: input.title.trim() || null } });
	},
	Effect.catchTags({
		LinkAlreadySaved: () =>
			Effect.fail(new SaveLinkFailed({ message: "You already saved this link." })),
		BadRequestProblem: () => Effect.fail(invalidUrl),
		// The network, a 5xx, or a response that doesn't decode.
		HttpClientError: () => Effect.fail(couldNotSave),
		SchemaError: () => Effect.fail(couldNotSave),
		InternalServerErrorProblem: () => Effect.fail(couldNotSave)
	})
);
