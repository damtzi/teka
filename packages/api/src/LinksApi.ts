import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api";
import {
	AlreadyFetching,
	ArticleContent,
	ContentNotReady,
	InvalidCursor,
	Link,
	LinkAlreadySaved,
	LinkId,
	LinkNotFound,
	LinksPage,
	LinkTitle,
	LinkUrl
} from "@teka/domain";
import { Authentication } from "./Authentication.ts";

export class LinksApi extends HttpApiGroup.make("links")
	.add(
		HttpApiEndpoint.post("save", "/", {
			payload: Schema.Struct({
				url: LinkUrl,
				title: Schema.optionalKey(LinkTitle)
			}),
			success: Link.pipe(HttpApiSchema.status(201)),
			error: LinkAlreadySaved.pipe(HttpApiSchema.status(409))
		}),
		HttpApiEndpoint.get("list", "/", {
			query: {
				cursor: Schema.optionalKey(Schema.String),
				limit: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 })))
			},
			success: LinksPage,
			error: InvalidCursor.pipe(HttpApiSchema.status(400))
		}),
		// An id that is not a UUIDv7 fails the params schema: a 400 problem before the handler runs.
		HttpApiEndpoint.get("get", "/:id", {
			params: { id: LinkId },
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
