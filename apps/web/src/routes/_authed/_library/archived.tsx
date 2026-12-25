import { createFileRoute } from "@tanstack/react-router";
import { SelectLink } from "#features/links/components/select-link.tsx";

// `/archived`: the links the user archived, with no link open. `_library.tsx` draws the list.
export const Route = createFileRoute("/_authed/_library/archived")({ component: SelectLink });
