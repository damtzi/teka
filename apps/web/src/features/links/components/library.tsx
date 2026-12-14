import { listLinksQuery } from "#features/links/api/list-links.ts";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Predicate } from "effect";
import { useState, type FormEvent } from "react";
import { runtime } from "#lib/runtime.ts";
import { saveLink } from "#features/links/api/save-link.ts";

export function Library({ userId }: { readonly userId: string }) {
	const [url, setUrl] = useState("");
	const [title, setTitle] = useState("");
	const queryClient = useQueryClient();
	const links = useInfiniteQuery(listLinksQuery(userId));

	const save = useMutation({
		mutationFn: () => runtime.runPromise(saveLink({ url, title })),
		onSuccess: async () => {
			setUrl("");
			setTitle("");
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

	const submit = (event: FormEvent) => {
		event.preventDefault();
		if (!save.isPending) save.mutate();
	};

	return (
		<section>
			<form onSubmit={submit}>
				<h2>Save a link</h2>
				<label>
					URL{" "}
					<input
						name="url"
						type="url"
						required
						value={url}
						disabled={save.isPending}
						onChange={(event) => setUrl(event.target.value)}
					/>
				</label>
				<label>
					Title (optional){" "}
					<input
						name="title"
						value={title}
						disabled={save.isPending}
						onChange={(event) => setTitle(event.target.value)}
					/>
				</label>
				{/* An `Unauthorized` save sends the user to sign in instead (see `router.tsx`). */}
				{Predicate.isTagged(save.error, "SaveLinkFailed") && (
					<p role="alert">{save.error.message}</p>
				)}
				<button type="submit" disabled={save.isPending}>
					Save
				</button>
			</form>
			<h2>Your links</h2>
			{links.isPending ? (
				<p>Loading…</p>
			) : links.isError && !links.isFetchNextPageError ? (
				<p role="alert">
					Couldn’t load your links.{" "}
					<button type="button" onClick={() => void links.refetch()}>
						Try again
					</button>
				</p>
			) : (
				<div>
					{links.data.pages[0]?.links.length === 0 ? (
						<p>No links yet.</p>
					) : (
						<ul>
							{links.data.pages.flatMap((page) =>
								page.links.map((link) => (
									<li key={link.id}>
										<a href={link.url.href} target="_blank" rel="noopener noreferrer">
											{link.title ?? link.url.href}
										</a>
										{link.title === null ? null : ` · ${link.url.hostname}`}
									</li>
								))
							)}
						</ul>
					)}
					{links.isFetchNextPageError && <p role="alert">Couldn’t load more links.</p>}
					{links.hasNextPage && (
						<button
							type="button"
							disabled={links.isFetchingNextPage}
							onClick={() => void links.fetchNextPage()}
						>
							{links.isFetchingNextPage ? "Loading…" : "Load more"}
						</button>
					)}
				</div>
			)}
		</section>
	);
}
