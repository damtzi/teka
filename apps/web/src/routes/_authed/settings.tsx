import { createFileRoute } from "@tanstack/react-router";
import { Settings } from "lucide-react";
import { ComingSoon } from "#features/shell/components/coming-soon.tsx";

export const Route = createFileRoute("/_authed/settings")({
	component: () => (
		<ComingSoon
			icon={Settings}
			title="Settings are coming soon"
			description="Your profile, reading options and shortcuts will live here."
		/>
	)
});
