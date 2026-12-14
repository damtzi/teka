import { Layer, ManagedRuntime } from "effect";
import { FetchHttpClient } from "effect/http";
import { ApiClient } from "./api/api-client.ts";
import { Auth } from "./auth/services/auth.ts";

// The bridge from React to Effect (ADR 0005). Query and mutation functions run their Effects
// here with `runtime.runPromise`, which rejects with the Effect's typed error, such as
// `Unauthorized`.
export const runtime = ManagedRuntime.make(
	Layer.mergeAll(ApiClient.layer, Auth.layerHttp).pipe(Layer.provide(FetchHttpClient.layer))
);
