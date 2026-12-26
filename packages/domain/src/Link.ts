import { Schema, SchemaTransformation } from "effect";
import { FolderId, oneLine } from "./Folder.ts";
import { TagId } from "./Tag.ts";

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

/** The longest title a user can give a link, in characters. */
export const linkTitleMaxLength = 300;

/**
 * A title a user gives a link: one line. `null` or only spaces is none, so the page's own title shows. `LinkTitle`
 * is without the limit, because it also reads titles stored before there was one (ADR 10).
 */
export const NewLinkTitle = Schema.NullOr(Schema.String).pipe(
	Schema.decodeTo(
		Schema.NullOr(
			Schema.Trimmed.check(Schema.isNonEmpty(), Schema.isMaxLength(linkTitleMaxLength))
		),
		SchemaTransformation.transform({
			decode: (title) => (title === null ? null : oneLine(title) || null),
			encode: (title) => title
		})
	)
);

// Where fetching the link's article is (ADR 8). `pending` until the queue consumer settles it.
export const FetchStatus = Schema.Literals(["pending", "ready", "failed", "blocked", "too_large"]);
export type FetchStatus = typeof FetchStatus.Type;

// Why a link is `failed` or `blocked`: a code the web app turns into words.
export const FetchFailure = Schema.Literals([
	// Links saved before articles were fetched (stage 3a).
	"not_fetched",
	// The site didn't answer, or kept answering 5xx or 429, until the retries ran out.
	"unreachable",
	// Every try was stopped halfway, such as by the CPU limit on Workers Free.
	"too_heavy",
	"not_found",
	// 401, 403, 451, or a bot wall.
	"refused",
	// Not HTML, such as a PDF or an image.
	"not_html",
	// HTML with no readable article, such as a paywall or a page built by JavaScript.
	"no_article"
]);
export type FetchFailure = typeof FetchFailure.Type;

// What the list shows about a fetched article. The body comes from `GET /links/:id/content`.
export class ArticleSummary extends Schema.Class<ArticleSummary>("ArticleSummary")({
	kind: Schema.Literals(["article"]),
	title: Schema.NullOr(Schema.String),
	author: Schema.NullOr(Schema.String),
	siteName: Schema.NullOr(Schema.String),
	publishedAt: Schema.NullOr(Schema.String),
	excerpt: Schema.NullOr(Schema.String),
	readingMinutes: Schema.Int
}) {}

export class Link extends Schema.TaggedClass<Link>()("Link", {
	id: LinkId,
	url: LinkUrl,
	/** The title the user gave, or `null`. The article's title is in `article`. */
	title: LinkTitle,
	savedAt: Schema.DateTimeUtcFromString,
	/** When the user made it a favorite, or `null`. */
	favoritedAt: Schema.NullOr(Schema.DateTimeUtcFromString),
	/** When the user archived it, or `null`. Archived links leave Home, not Favorites (ADR 7). */
	archivedAt: Schema.NullOr(Schema.DateTimeUtcFromString),
	status: FetchStatus,
	failure: Schema.NullOr(FetchFailure),
	/** Set when `status` is `ready`. */
	article: Schema.NullOr(ArticleSummary),
	/** How many notes the user wrote on it. */
	noteCount: Schema.Int,
	/** The folder it is in, or `null`. Ids only: the names come with the folders (ADR 12). */
	folderId: Schema.NullOr(FolderId),
	/** Its tags, in no particular order. */
	tagIds: Schema.Array(TagId)
}) {}

// A link's cleaned article: sanitized HTML (ADR 8).
export class ArticleContent extends Schema.Class<ArticleContent>("ArticleContent")({
	kind: Schema.Literals(["article"]),
	html: Schema.String
}) {}

export class LinkAlreadySaved extends Schema.TaggedError<LinkAlreadySaved>()("LinkAlreadySaved", {
	linkId: LinkId,
	/** Home doesn't show it then, so the user has to be told where it is. */
	archived: Schema.Boolean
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
