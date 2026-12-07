import { HttpApi, HttpApiMiddleware } from "effect/http-api";
import { LinksApi } from "./LinksApi.ts";

export class Api extends HttpApi.make("teka")
	.add(LinksApi)
	.middleware(HttpApiMiddleware.ProblemDetails)
	.prefix("/api") {}
