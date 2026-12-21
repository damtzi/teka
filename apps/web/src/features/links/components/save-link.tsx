import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { Predicate } from "effect";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "#components/ui/button.tsx";
import { SaveLinkPopover } from "#components/ui/save-link-popover.tsx";
import { runtime } from "#lib/runtime.ts";
import { listLinksQuery } from "#features/links/api/list-links.ts";
import { saveLink } from "#features/links/api/save-link.ts";

// The top bar's Save link: the popover, the draft and the `save` mutation. A failed save keeps the
// popover open with the message under the field; a saved link closes it and says so in a toast.
export function SaveLink({ userId }: { readonly userId: string }) {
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
			const { queryKey } = listLinksQuery(userId);
			queryClient.setQueryData(
				queryKey,
				(data) => data && { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) }
			);
			await queryClient.invalidateQueries({ queryKey });
		}
	});

	// An `Unauthorized` save sends the user to sign in instead (see `router.tsx`).
	const error = Predicate.isTagged(save.error, "SaveLinkFailed") ? save.error.message : undefined;

	return (
		<SaveLinkPopover
			trigger={
				<Button size="sm">
					<Plus data-icon="inline-start" />
					Save link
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
			error={error}
			onSubmit={() => save.mutate(url)}
		/>
	);
}
