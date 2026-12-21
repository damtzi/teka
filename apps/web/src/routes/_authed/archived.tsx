import { createFileRoute } from "@tanstack/react-router";
import { Archive } from "lucide-react";
import { ComingSoon } from "#features/shell/components/coming-soon.tsx";

export const Route = createFileRoute("/_authed/archived")({
	component: () => (
		<ComingSoon
			icon={Archive}
			title="Archive is coming soon"
			description="Links you’re done with will rest here, out of Home."
		/>
	)
});
