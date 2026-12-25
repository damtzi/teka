import { LoaderCircle } from "lucide-react";
import { Button } from "#components/ui/button.tsx";

// The end of a paged list: "Load more" while there is more, or that it failed (DESIGN.md, Responsive:
// paging). Paper: "Home – list states".
export function LoadMore({
	list,
	failed
}: {
	/** An infinite query. */
	readonly list: {
		readonly hasNextPage: boolean;
		readonly isFetchingNextPage: boolean;
		readonly isFetchNextPageError: boolean;
		readonly fetchNextPage: () => unknown;
	};
	/** "Couldn’t load more links." */
	readonly failed: string;
}) {
	if (!list.hasNextPage) return null;
	const load = () => void list.fetchNextPage();
	if (list.isFetchNextPageError) {
		return (
			<div className="flex flex-col items-start gap-2 pt-4 pl-3">
				<p role="alert" className="text-sm text-danger">
					{failed}
				</p>
				<Button variant="outline" size="sm" disabled={list.isFetchingNextPage} onClick={load}>
					Try again
				</Button>
			</div>
		);
	}
	return (
		<div className="flex pt-2 pl-3">
			<Button variant="outline" size="sm" disabled={list.isFetchingNextPage} onClick={load}>
				{list.isFetchingNextPage && (
					<LoaderCircle data-icon="inline-start" className="animate-spin" />
				)}
				{list.isFetchingNextPage ? "Loading…" : "Load more"}
			</Button>
		</div>
	);
}
