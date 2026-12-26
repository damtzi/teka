import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api";
import {
	AlreadyFetching,
	ArticleContent,
	ContentNotReady,
	FolderId,
	FolderNotFound,
	InvalidCursor,
	Link,
	LinkAlreadySaved,
	LinkChanges,
	LinkId,
	LinkNotFound,
	LinksPage,
	LinkUrl,
	NewLinkTitle,
	TagId,
	TagName
} from "@teka/domain";
import { Authentication } from "./Authentication.ts";

// The lists share their parameters, response and error. A cursor works only on the list it came from.
export const pageQuery = {
	cursor: Schema.optionalKey(Schema.String),
	limit: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 })))
};
const page = {
	query: pageQuery,
	success: LinksPage,
	error: InvalidCursor.pipe(HttpApiSchema.status(400))
};

export class LinksApi extends HttpApiGroup.make("links")
	.add(
		HttpApiEndpoint.post("save", "/", {
			payload: Schema.Struct({
				url: LinkUrl,
				title: Schema.optionalKey(NewLinkTitle),
				folderId: Schema.optionalKey(Schema.NullOr(FolderId))
			}),
			success: Link.pipe(HttpApiSchema.status(201)),
			error: [
				LinkAlreadySaved.pipe(HttpApiSchema.status(409)),
				FolderNotFound.pipe(HttpApiSchema.status(404))
			]
		}),
		// Home: the links that are not archived.
		HttpApiEndpoint.get("list", "/", page),
		HttpApiEndpoint.get("favorites", "/favorites", page),
		HttpApiEndpoint.get("archived", "/archived", page),
		// An id that is not a UUIDv7 fails the params schema: a 400 problem before the handler runs.
		HttpApiEndpoint.get("get", "/:id", {
			params: { id: LinkId },
			success: Link,
			error: LinkNotFound.pipe(HttpApiSchema.status(404))
		}),
		// Favorite, archive, undo either, move to a folder, or change the title (ADR 10). The server sets the dates.
		HttpApiEndpoint.patch("update", "/:id", {
			params: { id: LinkId },
			payload: LinkChanges,
			success: Link,
			error: [
				LinkNotFound.pipe(HttpApiSchema.status(404)),
				FolderNotFound.pipe(HttpApiSchema.status(404))
			]
		}),
		// For good. Also 204 when it is already gone or another user's: a repeat is a success, and the answer
		// never says which ids exist (ADR 10).
		HttpApiEndpoint.delete("remove", "/:id", {
			params: { id: LinkId },
			success: HttpApiSchema.NoContent
		}),
		// By name: creates the tag if there is none (ADR 12).
		HttpApiEndpoint.post("tag", "/:id/tags", {
			params: { id: LinkId },
			payload: Schema.Struct({ name: TagName }),
			success: Link,
			error: LinkNotFound.pipe(HttpApiSchema.status(404))
		}),
		HttpApiEndpoint.delete("untag", "/:id/tags/:tagId", {
			params: { id: LinkId, tagId: TagId },
			success: Link,
			error: LinkNotFound.pipe(HttpApiSchema.status(404))
		}),
		// The cleaned article. Its own request, so the list never carries bodies (ADR 8).
		HttpApiEndpoint.get("content", "/:id/content", {
			params: { id: LinkId },
			success: ArticleContent,
			error: [
				LinkNotFound.pipe(HttpApiSchema.status(404)),
				ContentNotReady.pipe(HttpApiSchema.status(409))
			]
		}),
		// Retry (or Fetch, for links saved before stage 3a): back to `pending`, queued again.
		HttpApiEndpoint.post("refetch", "/:id/fetch", {
			params: { id: LinkId },
			success: Link.pipe(HttpApiSchema.status(202)),
			error: [
				LinkNotFound.pipe(HttpApiSchema.status(404)),
				AlreadyFetching.pipe(HttpApiSchema.status(409))
			]
		})
	)
	.middleware(Authentication)
	.prefix("/links") {}
