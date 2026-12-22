import { createFileRoute } from "@tanstack/react-router";

// `/` with no link open. From lg up the pane beside the list says to pick one; below lg the list
// takes the whole panel and this is hidden (`_home.tsx`). Paper: "Home – list, desktop".
export const Route = createFileRoute("/_authed/_home/")({
	component: () => (
		<div className="flex flex-1 items-center justify-center p-6">
			<p className="text-sm text-content-secondary">Select a link to read it</p>
		</div>
	)
});
