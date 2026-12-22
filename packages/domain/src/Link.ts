import { Schema, SchemaTransformation } from "effect";

export const UserId = Schema.String.pipe(Schema.brand("UserId"));
export type UserId = typeof UserId.Type;

export const LinkId = Schema.String.check(Schema.isUUID(7)).pipe(Schema.brand("LinkId"));
export type LinkId = typeof LinkId.Type;

export const LinkUrl = Schema.URLFromString.check(
	Schema.makeFilter((url) => url.protocol === "http:" || url.protocol === "https:", {
		message: "Expected an http or https URL"
	})
);

export const LinkTitle = Schema.NullOr(Schema.String).pipe(
	Schema.decodeTo(
		Schema.NullOr(Schema.Trimmed.check(Schema.isNonEmpty())),
		SchemaTransformation.transform({
			decode: (title) => title?.trim() || null,
			encode: (title) => title
		})
	)
);
export type LinkTitle = typeof LinkTitle.Type;

export class Link extends Schema.TaggedClass<Link>()("Link", {
	id: LinkId,
	url: LinkUrl,
	title: LinkTitle,
	savedAt: Schema.DateTimeUtcFromString
}) {}

export class LinkAlreadySaved extends Schema.TaggedError<LinkAlreadySaved>()("LinkAlreadySaved", {
	linkId: LinkId
}) {}

// Missing, or saved by another user: the API answers both the same, so ids of other users' links
// stay private.
export class LinkNotFound extends Schema.TaggedError<LinkNotFound>()("LinkNotFound", {}) {}

export const normalizeUrl = (url: URL): string => {
	const params = new URLSearchParams(
		[...url.searchParams].filter(([key]) => !key.startsWith("utm_"))
	);
	const search = params.size > 0 ? `?${params}` : "";
	return `${url.origin}${url.pathname.replace(/\/+$/, "")}${search}`;
};
