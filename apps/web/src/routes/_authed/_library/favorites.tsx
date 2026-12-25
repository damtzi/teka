import { createFileRoute } from "@tanstack/react-router";
import { SelectLink } from "#features/links/components/select-link.tsx";

// `/favorites`: the links the user made favorites, with no link open. `_library.tsx` draws the list.
export const Route = createFileRoute("/_authed/_library/favorites")({ component: SelectLink });
