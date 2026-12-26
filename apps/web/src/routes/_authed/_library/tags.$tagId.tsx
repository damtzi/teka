import { createFileRoute } from "@tanstack/react-router";
import { SelectLink } from "#features/links/components/select-link.tsx";

// `/tags/$tagId`: the links with a tag, with none open. `_library.tsx` draws the list, which also says so
// when the tag doesn't exist.
export const Route = createFileRoute("/_authed/_library/tags/$tagId")({ component: SelectLink });
