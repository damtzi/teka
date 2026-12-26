import { searchMaxLength, SearchResults } from "@teka/domain";
import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup } from "effect/http-api";
import { Authentication } from "./Authentication.ts";

// Links and notes in one answer (ADR 13). Not paged: a more precise search is the next page.
export class SearchApi extends HttpApiGroup.make("search")
	.add(
		HttpApiEndpoint.get("search", "/", {
			query: { q: Schema.String.check(Schema.isMaxLength(searchMaxLength)) },
			success: SearchResults
		})
	)
	.middleware(Authentication)
	.prefix("/search") {}
