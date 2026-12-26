import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { FolderId } from "@teka/domain";
import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "#components/ui/button.tsx";
import { SaveLinkPopover } from "#components/ui/save-link-popover.tsx";
import { useIsMobile } from "#hooks/use-mobile.ts";
import { runtime } from "#lib/runtime.ts";
import { groupsKey, groupsQuery } from "#features/groups/api/groups.ts";
import { FolderPicker } from "#features/groups/components/folder-picker.tsx";
import { linkListsKey, listLinksQuery } from "#features/links/api/list-links.ts";
import { saveLink, SaveLinkFailed } from "#features/links/api/save-link.ts";
import { linkSearch } from "./link-view.ts";

// The top bar's Save link: the popover (a bottom sheet on phones), the draft and the `save`
// mutation. A failed save keeps it open with the message under the field; a saved link closes it and
// says so in a toast.
export function SaveLink({
	userId,
	viewedFolder
}: {
	readonly userId: string;
	/** The folder whose list is on screen, which a new link goes in by default. */
	readonly viewedFolder: FolderId | null;
}) {
	const phone = useIsMobile();
	const [open, setOpen] = useState(false);
	const [url, setUrl] = useState("");
	const queryClient = useQueryClient();
	// The folder being viewed, unless the user chose another. Kept with the draft, until it is saved.
	const [chosen, setChosen] = useState<{ readonly id: FolderId | null }>();
	const { data: folders } = useQuery(groupsQuery(userId, "folder"));
	const wanted = chosen ? chosen.id : viewedFolder;
	// One that was deleted since is No folder.
	const folder = folders?.find(({ id }) => id === wanted);
	const folderId = folder ? wanted : null;

	const save = useMutation({
		mutationFn: (draft: { readonly url: string; readonly folderId: FolderId | null }) =>
			runtime.runPromise(saveLink({ ...draft, title: "" })),
		onSuccess: async (_saved, { folderId: savedIn }) => {
			setOpen(false);
			setUrl("");
			setChosen(undefined);
			toast("Link saved");
			// A new link goes on top, so the cursors of the pages after the first are stale: keep the
			// first page only, and refetch it.
			for (const list of ["home", `folder-${savedIn}`] as const) {
				queryClient.setQueryData(
					listLinksQuery(userId, list).queryKey,
					(data) =>
						data && { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) }
				);
			}
			// The count of its folder.
			void queryClient.invalidateQueries({ queryKey: groupsKey(userId, "folder") });
			await queryClient.invalidateQueries({ queryKey: linkListsKey(userId) });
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
			folder={folder?.name ?? "No folder"}
			folderPicker={({ sheet, close }) => (
				<FolderPicker
					userId={userId}
					sheet={sheet}
					selected={folderId}
					onPick={(picked) => setChosen({ id: picked?.id ?? null })}
					onDone={close}
				/>
			)}
			onSubmit={() => save.mutate({ url, folderId })}
		/>
	);
}
