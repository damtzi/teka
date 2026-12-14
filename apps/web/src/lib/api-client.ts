import { Api } from "@teka/api";
import { Context, Layer } from "effect";
import { HttpApiClient } from "effect/http-api";

// The links API, typed from the `@teka/api` contract the Worker implements. Same origin, so
// requests go to `/api/...` and the browser adds the session cookie.
export class ApiClient extends Context.Service<ApiClient, HttpApiClient.ForApi<typeof Api>>()(
	"@teka/web/api-client"
) {
	static readonly layer = Layer.effect(ApiClient, HttpApiClient.make(Api));
}
