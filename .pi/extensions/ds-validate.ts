// After every `edit` or `write`, runs the design-system validator on the edited file and hands new
// errors back to the agent in the same turn (the pi version of Claude Code's PostToolUse hook).
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import path from "node:path";

export default function (pi: ExtensionAPI) {
	pi.on("tool_result", async (event, ctx) => {
		if (event.toolName !== "edit" && event.toolName !== "write") return;
		if (event.isError) return;
		const file = (event.input as { path?: string }).path;
		if (!file) return;
		const result = await pi.exec(
			"node",
			["scripts/ds-validate.ts", "--file", path.resolve(ctx.cwd, file)],
			{ cwd: ctx.cwd, timeout: 60_000, signal: ctx.signal }
		);
		if (result.code !== 2) return;
		return {
			content: [...event.content, { type: "text", text: `\n${result.stderr.trim()}` }],
			isError: true
		};
	});
}
