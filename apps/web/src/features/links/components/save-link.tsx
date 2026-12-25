import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "#components/ui/button.tsx";
import { SaveLinkPopover } from "#components/ui/save-link-popover.tsx";
import { useIsMobile } from "#hooks/use-mobile.ts";
import { runtime } from "#lib/runtime.ts";
import { listLinksQuery } from "#features/links/api/list-links.ts";
import { saveLink, SaveLinkFailed } from "#features/links/api/save-link.ts";
import { linkSearch } from "./link-view.ts";

// The top bar's Save link: the popover (a bottom sheet on phones), the draft and the `save`
// mutation. A failed save keeps it open with the message under the field; a saved link closes it and
// says so in a toast.
export function SaveLink({ userId }: { readonly userId: string }) {
	const phone = useIsMobile();
	const [open, setOpen] = useState(false);
	const [url, setUrl] = useState("");
	const queryClient = useQueryClient();

	const save = useMutation({
		mutationFn: (draft: string) => runtime.runPromise(saveLink({ url: draft, title: "" })),
		onSuccess: async () => {
			setOpen(false);
			setUrl("");
			toast("Link saved");
			// A new link goes on top, so the cursors of the pages after the first are stale: keep the
			// first page only, and refetch it.
			const { queryKey } = listLinksQuery(userId, "home");
			queryClient.setQueryData(
				queryKey,
				(data) => data && { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) }
			);
			await queryClient.invalidateQueries({ queryKey });
		}
	});

	// An `Unauthorized` save sends the user to sign in instead (see `router.tsx`).
	const error = save.error instanceof SaveLinkFailed ? save.error : undefined;

	return (
		<SaveLinkPopover
			layout={phone ? "sheet" : "popover"}
			trigger={
				// On phones a "+" icon Button (DESIGN.md, Responsive): the label would crowd the bar.
				<Button size={phone ? "icon-lg" : "sm"} aria-label={phone ? "Save link" : undefined}>
					<Plus data-icon={phone ? undefined : "inline-start"} />
					{!phone && "Save link"}
				</Button>
			}
			open={open}
			onOpenChange={(next) => {
				setOpen(next);
				// Reopening starts without the last error; the draft stays until it is saved.
				if (next) save.reset();
			}}
			url={url}
			onUrlChange={setUrl}
			saving={save.isPending}
			error={error?.message}
			action={
				error?.archivedId && (
					<Button
						variant="outline"
						size={phone ? "lg" : "sm"}
						nativeButton={false}
						render={
							<Link
								to="/links/$linkId"
								params={{ linkId: error.archivedId }}
								search={linkSearch("archived")}
								onClick={() => {
									setOpen(false);
									setUrl("");
								}}
							/>
						}
					>
						Open in Archived
					</Button>
				)
			}
			onSubmit={() => save.mutate(url)}
		/>
	);
}
