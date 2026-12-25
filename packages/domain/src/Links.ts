import { Context, Effect, Schema } from "effect";
import {
	ArticleContent,
	FetchStatus,
	Link,
	LinkAlreadySaved,
	type LinkId,
	LinkNotFound,
	type LinkTitle,
	type UserId
} from "./Link.ts";

export const LinksPage = Schema.Struct({
	links: Schema.Array(Link),
	nextCursor: Schema.NullOr(Schema.String)
});
export type LinksPage = typeof LinksPage.Type;

/** The lists of links: Home (not archived), Favorites and Archived (ADR 7). */
export const LinkView = Schema.Literals(["home", "favorites", "archived"]);
export type LinkView = typeof LinkView.Type;

/** What a client may change on a link. A field left out stays as it is (ADR 10). */
export const LinkChanges = Schema.Struct({
	favorited: Schema.optionalKey(Schema.Boolean),
	archived: Schema.optionalKey(Schema.Boolean)
}).check(
	Schema.makeFilter(
		(changes) => changes.favorited !== undefined || changes.archived !== undefined,
		{ message: "Expected at least one field to change" }
	)
);
export type LinkChanges = typeof LinkChanges.Type;

// The cursor is malformed, or belongs to another list.
export class InvalidCursor extends Schema.TaggedError<InvalidCursor>()("InvalidCursor", {}) {}

// The link has no stored article: it is pending, failed, blocked or too large.
export class ContentNotReady extends Schema.TaggedError<ContentNotReady>()("ContentNotReady", {
	status: FetchStatus
}) {}

// Retry while the link is already being fetched.
export class AlreadyFetching extends Schema.TaggedError<AlreadyFetching>()("AlreadyFetching", {}) {}

export class Links extends Context.Service<
	Links,
	{
		/** Saves the link as `pending` and queues it for fetching. */
		readonly save: (input: {
			readonly userId: UserId;
			readonly url: URL;
			readonly title: LinkTitle;
		}) => Effect.Effect<Link, LinkAlreadySaved>;
		/** One page of a list, newest first by the date the list is about. */
		readonly list: (input: {
			readonly userId: UserId;
			readonly view: LinkView;
			readonly cursor: string | null;
			readonly limit: number;
		}) => Effect.Effect<LinksPage, InvalidCursor>;
		readonly get: (input: {
			readonly userId: UserId;
			readonly id: LinkId;
		}) => Effect.Effect<Link, LinkNotFound>;
		/**
		 * Makes a link a favorite or archives it, or undoes either. Safe to repeat: a link that is
		 * already a favorite keeps its first date.
		 */
		readonly update: (input: {
			readonly userId: UserId;
			readonly id: LinkId;
			readonly changes: LinkChanges;
		}) => Effect.Effect<Link, LinkNotFound>;
		/** The cleaned article of a `ready` link. */
		readonly content: (input: {
			readonly userId: UserId;
			readonly id: LinkId;
		}) => Effect.Effect<ArticleContent, LinkNotFound | ContentNotReady>;
		/** Sets a link that is not `pending` back to `pending` and queues it again. */
		readonly refetch: (input: {
			readonly userId: UserId;
			readonly id: LinkId;
		}) => Effect.Effect<Link, LinkNotFound | AlreadyFetching>;
	}
>()("@teka/domain/Links") {}
