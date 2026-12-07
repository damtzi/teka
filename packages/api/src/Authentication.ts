import { Context } from "effect";
import { HttpApiError, HttpApiMiddleware } from "effect/http-api";
import type { UserId } from "@teka/domain";

export class CurrentUser extends Context.Service<CurrentUser, { readonly id: UserId }>()(
	"@teka/api/CurrentUser"
) {}

export class Authentication extends HttpApiMiddleware.Service<
	Authentication,
	{ provides: CurrentUser }
>()("@teka/api/Authentication", {
	error: HttpApiError.Unauthorized
}) {}
