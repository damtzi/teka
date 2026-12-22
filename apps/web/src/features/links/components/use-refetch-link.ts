import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { LinkId } from "@teka/domain";
import { Predicate } from "effect";
import { toast } from "sonner";
import { refetchLink } from "#features/links/api/link-content.ts";
import { runtime } from "#lib/runtime.ts";

// Retry, from a row or the reader: the link goes back to `pending`, and the list's polling picks up
// the result. Already fetching counts as done.
export function useRefetchLink(userId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (id: LinkId) => runtime.runPromise(refetchLink(id)),
		onSettled: (_data, error) => {
			if (error && !Predicate.isTagged(error, "AlreadyFetching")) {
				toast("Couldn’t retry. Try again.");
			}
			return queryClient.invalidateQueries({ queryKey: ["links", userId] });
		}
	});
}
