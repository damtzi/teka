import { DevToolsVite } from "@effect/ui-devtools/node";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [tailwindcss(), DevToolsVite.plugin()],
	server: {
		proxy: {
			// The local Worker from `pnpm --filter @teka/server dev` (ADR 0002). The object form keeps
			// the browser's `Host` (the string form would rewrite it), so better-auth sees the same
			// origin as the request's `Origin` and accepts sign-in.
			"/api": { target: "http://localhost:1337" }
		}
	}
});
