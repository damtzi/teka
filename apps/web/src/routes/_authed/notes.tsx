import { createFileRoute } from "@tanstack/react-router";
import { NotebookPen } from "lucide-react";
import { ComingSoon } from "#features/shell/components/coming-soon.tsx";

export const Route = createFileRoute("/_authed/notes")({
	component: () => (
		<ComingSoon
			icon={NotebookPen}
			title="Notes are coming soon"
			description="You’ll be able to add notes to a link and find them here."
		/>
	)
});
