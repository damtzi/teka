import { createFileRoute } from "@tanstack/react-router";
import { Heart } from "lucide-react";
import { ComingSoon } from "#features/shell/components/coming-soon.tsx";

export const Route = createFileRoute("/_authed/favorites")({
	component: () => (
		<ComingSoon
			icon={Heart}
			title="Favorites are coming soon"
			description="You’ll be able to keep the links you love here."
		/>
	)
});
