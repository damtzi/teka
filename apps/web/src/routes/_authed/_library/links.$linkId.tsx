import { createFileRoute, notFound } from "@tanstack/react-router";
import { LinkId, NoteId } from "@teka/domain";
import { Option, Predicate, Schema } from "effect";
import { getLinkQuery } from "#features/links/api/get-link.ts";
import { linkSearch, type LinkSearch } from "#features/links/components/link-view.ts";
import {
	LinkNotFoundView,
	LinkUnavailableView,
	Reader,
	ReaderPending
} from "#features/links/components/reader.tsx";

// `/links/$linkId`: a link open in the reader, beside the list it was opened from (a child of
// `_library.tsx`).
//
// - `params.parse` checks the id with the same `LinkId` schema as the API. A malformed id is "not
//   found" at once, with no request.
// - `validateSearch` reads focus mode from `?focus=1`, the list beside it from `?in=` (ADR 10) and the
//   highlighted note from `?note=` (ADR 11), so a reload or a shared address keeps them.
// - The loader fetches the link, or reuses it from the list's cache. The API's 404 becomes the
//   router's `notFound()`, which renders `notFoundComponent` in the reader pane.
export const Route = createFileRoute("/_authed/_library/links/$linkId")({
	params: {
		parse: ({ linkId }) => {
			const id = Schema.decodeUnknownOption(LinkId)(linkId);
			if (Option.isNone(id)) throw notFound();
			return { linkId: id.value };
		},
		stringify: ({ linkId }) => ({ linkId })
	},
	// Anything else is dropped rather than shown as an error.
	validateSearch: (search: Record<string, unknown>): LinkSearch =>
		linkSearch(
			search.in === "favorites" || search.in === "archived" || search.in === "notes"
				? search.in
				: "home",
			{
				focus: search.focus === 1,
				note: Option.getOrUndefined(Schema.decodeUnknownOption(NoteId)(search.note))
			}
		),
	loader: async ({ context: { queryClient, session }, params }) => {
		try {
			await queryClient.ensureQueryData(getLinkQuery(queryClient, session.user.id, params.linkId));
		} catch (error) {
			if (Predicate.isTagged(error, "LinkNotFound")) throw notFound();
			throw error;
		}
	},
	component: function LinkRoute() {
		const { session } = Route.useRouteContext();
		const { linkId } = Route.useParams();
		const { note } = Route.useSearch();
		return <Reader userId={session.user.id} linkId={linkId} note={note} />;
	},
	pendingComponent: ReaderPending,
	notFoundComponent: LinkNotFoundView,
	errorComponent: LinkUnavailableView
});
