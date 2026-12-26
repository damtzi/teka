import { Context, Effect, Schema } from "effect";
import { FolderId, type FolderNotFound } from "./Folder.ts";
import {
	ArticleContent,
	FetchStatus,
	Link,
	LinkAlreadySaved,
	type LinkId,
	LinkNotFound,
	type LinkTitle,
	NewLinkTitle,
	type UserId
} from "./Link.ts";
import type { TagId, TagName, TagNotFound } from "./Tag.ts";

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
	archived: Schema.optionalKey(Schema.Boolean),
	/** `null` takes it out of its folder. */
	folderId: Schema.optionalKey(Schema.NullOr(FolderId)),
	/** `null` removes the user's title, so the page's own shows. */
	title: Schema.optionalKey(NewLinkTitle)
}).check(
	Schema.makeFilter((changes) => Object.values(changes).some((change) => change !== undefined), {
		message: "Expected at least one field to change"
	})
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
			readonly folderId: FolderId | null;
		}) => Effect.Effect<Link, LinkAlreadySaved | FolderNotFound>;
		/** One page of a list, newest first by the date the list is about. */
		readonly list: (input: {
			readonly userId: UserId;
			readonly view: LinkView;
			readonly cursor: string | null;
			readonly limit: number;
		}) => Effect.Effect<LinksPage, InvalidCursor>;
		/** One page of a folder, newest first by when each was saved. Archived links are in it too. */
		readonly listFolder: (input: {
			readonly userId: UserId;
			readonly folderId: FolderId;
			readonly cursor: string | null;
			readonly limit: number;
		}) => Effect.Effect<LinksPage, InvalidCursor | FolderNotFound>;
		/** The same for the links with a tag. */
		readonly listTag: (input: {
			readonly userId: UserId;
			readonly tagId: TagId;
			readonly cursor: string | null;
			readonly limit: number;
		}) => Effect.Effect<LinksPage, InvalidCursor | TagNotFound>;
		readonly get: (input: {
			readonly userId: UserId;
			readonly id: LinkId;
		}) => Effect.Effect<Link, LinkNotFound>;
		/**
		 * Makes a link a favorite, archives it, undoes either, moves it to a folder, or changes its title. Safe to
		 * repeat: a link that is already a favorite keeps its first date.
		 */
		readonly update: (input: {
			readonly userId: UserId;
			readonly id: LinkId;
			readonly changes: LinkChanges;
		}) => Effect.Effect<Link, LinkNotFound | FolderNotFound>;
		/**
		 * Deletes a link for good, with its article, notes and tag pairings. Safe to repeat: a link that is already
		 * gone, or another user's, changes nothing (ADR 10).
		 */
		readonly remove: (input: {
			readonly userId: UserId;
			readonly id: LinkId;
		}) => Effect.Effect<void>;
		/** Puts a tag on a link, and creates the tag if there is none of that name. Safe to repeat. */
		readonly tag: (input: {
			readonly userId: UserId;
			readonly id: LinkId;
			readonly name: TagName;
		}) => Effect.Effect<Link, LinkNotFound>;
		/** Takes a tag off a link. Safe to repeat. The tag stays, also when no link has it. */
		readonly untag: (input: {
			readonly userId: UserId;
			readonly id: LinkId;
			readonly tagId: TagId;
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
