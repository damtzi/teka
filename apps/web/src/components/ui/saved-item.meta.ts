import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const savedItemMeta = {
	component: "SavedItem",
	whenNotToUse: [
		{
			when: "A row that is not a saved link, such as a folder or a setting",
			why: "SavedItem shows a link's site, title and date, and opens it in the reader.",
			instead: "<Item>"
		}
	],
	aliases: ["link row", "list row", "saved link", "library item"],
	// Rows go in a <SavedItemList label="Today">. The router's <Link> marks the open link
	// aria-current="page", which draws the selected fill. <SavedItemSkeleton /> while it loads.
	// Before its article is fetched, pass `status` and `statusText` ("Fetching article…"); failed and
	// blocked rows take `onRetry`, which shows Retry under the link.
	// The row draws its own controls: `onFavorite` and `onArchive` toggle, `onDelete` asks before it deletes.
	// When the row opens the original site (a setting), pass the reader's <Link> as `reader`.
	// `notes` is how many notes it has. `archivedMark` says which rows are archived, in a mixed list.
	example:
		'<SavedItemList label="Today"><SavedItem render={<Link to="/links/$linkId" params={{ linkId: link.id }} />} title="Local-first software" site="inkandswitch.com" author="Martin Kleppmann" excerpt="You own your data, in spite of the cloud." readingTime="32 min" savedAt="2h ago" favorite original={link.url.href} onFavorite={toggleFavorite} onArchive={toggleArchive} onEditTitle={editTitle} onDelete={askToDelete} /></SavedItemList>',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
