import { createFileRoute } from "@tanstack/react-router";
import { SelectLink } from "#features/links/components/select-link.tsx";

// `/folders/$folderId`: a folder's links, with none open. `_library.tsx` draws the list, which also says so
// when the folder doesn't exist.
export const Route = createFileRoute("/_authed/_library/folders/$folderId")({
	component: SelectLink
});
