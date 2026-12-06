import { Schema } from "effect";
import { Html } from "effect/ui/html";

export const App = Html.component({
	name: "App",
	model: Schema.Null,
	message: Schema.Never
}).make({
	init: () => null,
	update: ($) => $.model,
	view: (h) =>
		h.main
			.class("min-h-screen grid place-items-center bg-stone-50 text-stone-900")
			.children(h.h1.class("text-4xl font-semibold tracking-tight").children("Teka"))
});
