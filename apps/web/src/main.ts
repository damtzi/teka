import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import { BrowserHost } from "effect/ui/html";
import { App } from "./App.ts";

const Main = Layer.suspend(() => BrowserHost.mount(App, {}, document.getElementById("root")!)).pipe(
	Layer.provide(FetchHttpClient.layer)
);

Layer.launch(Main).pipe(Effect.runFork);
