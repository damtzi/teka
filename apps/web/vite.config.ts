/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
	// The router plugin goes before React's: it generates `src/route-tree.gen.ts` from
	// `src/routes` and splits each route into its own chunk.
	plugins: [
		tanstackRouter({
			target: "react",
			autoCodeSplitting: true,
			generatedRouteTree: "./src/route-tree.gen.ts"
		}),
		react(),
		tailwindcss()
	],
	server: {
		proxy: {
			// The local Worker from `pnpm --filter @teka/server dev` (ADR 0002). The object form keeps
			// the browser's `Host` (the string form would rewrite it), so better-auth sees the same
			// origin as the request's `Origin` and accepts sign-in. `ws` passes the live updates'
			// WebSocket (`/api/live`, ADR 9) through too.
			"/api": { target: "http://localhost:1337", ws: true }
		}
	},
	test: {
		environment: "jsdom",
		// jsdom's page, so relative `/api/...` URLs resolve as in the browser.
		environmentOptions: { jsdom: { url: "http://localhost" } }
	}
});
