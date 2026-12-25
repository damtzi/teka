import { createFileRoute } from "@tanstack/react-router";
import { SelectNote } from "#features/notes/components/note-list.tsx";

// `/notes`: every note of the user, with none open. `_library.tsx` draws the list.
export const Route = createFileRoute("/_authed/_library/notes")({
	component: function NotesRoute() {
		return <SelectNote userId={Route.useRouteContext().session.user.id} />;
	}
});
