import { HttpApi, HttpApiMiddleware } from "effect/http-api";
import { FoldersApi } from "./FoldersApi.ts";
import { LinksApi } from "./LinksApi.ts";
import { NotesApi } from "./NotesApi.ts";
import { SearchApi } from "./SearchApi.ts";
import { TagsApi } from "./TagsApi.ts";

export class Api extends HttpApi.make("teka")
	.add(LinksApi)
	.add(NotesApi)
	.add(FoldersApi)
	.add(TagsApi)
	.add(SearchApi)
	.middleware(HttpApiMiddleware.ProblemDetails)
	.prefix("/api") {}
