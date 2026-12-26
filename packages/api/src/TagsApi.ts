import {
	Tag,
	TagId,
	TagName,
	TagNameTaken,
	TagNotFound,
	InvalidCursor,
	LinksPage
} from "@teka/domain";
import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api";
import { Authentication } from "./Authentication.ts";
import { pageQuery } from "./LinksApi.ts";

// Tags (ADR 12). `/links/:id/tags` puts them on a link and takes them off.
export class TagsApi extends HttpApiGroup.make("tags")
	.add(
		// All of them, with how many links each has. Not paged.
		HttpApiEndpoint.get("list", "/", { success: Schema.Array(Tag) }),
		HttpApiEndpoint.post("create", "/", {
			payload: Schema.Struct({ name: TagName }),
			success: Tag.pipe(HttpApiSchema.status(201)),
			error: TagNameTaken.pipe(HttpApiSchema.status(409))
		}),
		HttpApiEndpoint.patch("rename", "/:id", {
			params: { id: TagId },
			payload: Schema.Struct({ name: TagName }),
			success: Tag,
			error: [
				TagNotFound.pipe(HttpApiSchema.status(404)),
				TagNameTaken.pipe(HttpApiSchema.status(409))
			]
		}),
		HttpApiEndpoint.delete("remove", "/:id", {
			params: { id: TagId },
			success: HttpApiSchema.NoContent
		}),
		// The links that have it, archived ones too, ordered like Home.
		HttpApiEndpoint.get("links", "/:id/links", {
			params: { id: TagId },
			query: pageQuery,
			success: LinksPage,
			error: [
				InvalidCursor.pipe(HttpApiSchema.status(400)),
				TagNotFound.pipe(HttpApiSchema.status(404))
			]
		})
	)
	.middleware(Authentication)
	.prefix("/tags") {}
