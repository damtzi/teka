import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api";
import { InvalidCursor, Link, LinkAlreadySaved, LinksPage, LinkTitle, LinkUrl } from "@teka/domain";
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
		})
	)
	.middleware(Authentication)
	.prefix("/links") {}
