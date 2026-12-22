import { createFileRoute, notFound } from "@tanstack/react-router";
import { LinkId } from "@teka/domain";
import { Option, Predicate, Schema } from "effect";
import { getLinkQuery } from "#features/links/api/get-link.ts";
import {
	LinkNotFoundView,
	LinkUnavailableView,
	Reader,
	ReaderPending
} from "#features/links/components/reader.tsx";

// `/links/$linkId`: a link open in the reader, beside Home's list (a child of `_home.tsx`).
//
// - `params.parse` checks the id with the same `LinkId` schema as the API. A malformed id is "not
//   found" at once, with no request.
// - `validateSearch` reads focus mode from `?focus=1`, so a reload or a shared address keeps it.
// - The loader fetches the link, or reuses it from the list's cache. The API's 404 becomes the
//   router's `notFound()`, which renders `notFoundComponent` in the reader pane.
export const Route = createFileRoute("/_authed/_home/links/$linkId")({
	params: {
		parse: ({ linkId }) => {
			const id = Schema.decodeUnknownOption(LinkId)(linkId);
			if (Option.isNone(id)) throw notFound();
			return { linkId: id.value };
		},
		stringify: ({ linkId }) => ({ linkId })
	},
	// Anything but `focus=1` is dropped rather than shown as an error.
	validateSearch: (search: Record<string, unknown>): { focus?: 1 } =>
		search.focus === 1 ? { focus: 1 } : {},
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
		return <Reader userId={session.user.id} linkId={linkId} />;
	},
	pendingComponent: ReaderPending,
	notFoundComponent: LinkNotFoundView,
	errorComponent: LinkUnavailableView
});
