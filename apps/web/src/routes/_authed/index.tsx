import { createFileRoute } from "@tanstack/react-router";
import { Library } from "#features/links/components/library.tsx";

export const Route = createFileRoute("/_authed/")({
	component: function Home() {
		const { session } = Route.useRouteContext();
		// Keyed by user, so another account starts with an empty form.
		return <Library key={session.user.id} userId={session.user.id} />;
	}
});
