// After every file edit, runs the design-system validator on the edited files and hands new errors
// back to the agent in the same turn (the Amp version of Claude Code's PostToolUse hook).
import type { PluginAPI } from "@ampcode/plugin";

const editTools = ["edit_file", "create_file", "apply_patch"];

export default function (amp: PluginAPI) {
	amp.on("tool.result", async (event) => {
		if (event.status !== "done" || !editTools.includes(event.tool)) return;
		const root = amp.system.workspaceRoot;
		const files = amp.helpers.filesModifiedByToolCall(event) ?? [];
		if (root === null || files.length === 0) return;
		const cwd = amp.helpers.filePathFromURI(root);
		const errors: Array<string> = [];
		for (const uri of files) {
			const file = amp.helpers.filePathFromURI(uri);
			const result = await amp.$`cd ${cwd} && node scripts/ds-validate.ts --file ${file}`;
			if (result.exitCode === 2) errors.push(result.stderr.trim());
		}
		if (errors.length === 0) return;
		return { status: "error", error: errors.join("\n\n"), output: event.output };
	});
}
