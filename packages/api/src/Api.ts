import { HttpApi, HttpApiMiddleware } from "effect/http-api";
import { LinksApi } from "./LinksApi.ts";
import { NotesApi } from "./NotesApi.ts";

export class Api extends HttpApi.make("teka")
	.add(LinksApi)
	.add(NotesApi)
	.middleware(HttpApiMiddleware.ProblemDetails)
	.prefix("/api") {}
