import { infiniteQueryOptions } from "@tanstack/react-query";
import type { LinkId } from "@teka/domain";
import { Effect, Schema } from "effect";
import { ApiClient } from "#lib/api-client.ts";
import { runtime } from "#lib/runtime.ts";

// The notes couldn't be loaded, such as when the network or the Worker is down.
export class NotesUnavailable extends Schema.TaggedError<NotesUnavailable>()(
	"NotesUnavailable",
	{}
) {}

/** The prefix of every list of notes. Under `["links", userId]`, so a reconnect refetches them (ADR 9). */
export const notesKey = (userId: string) => ["links", userId, "notes"] as const;

/** One link's notes, or all of the user's with `null` (the Notes page). */
export const noteListKey = (userId: string, linkId: LinkId | null) =>
	[...notesKey(userId), linkId ?? "all"] as const;

// Newest first, one page per "Load more". One link rarely has more than a page of notes. Fails with
// `InvalidCursor`, `Unauthorized` or `NotesUnavailable`.
export const listNotesQuery = (userId: string, linkId: LinkId | null) =>
	infiniteQueryOptions({
		queryKey: noteListKey(userId, linkId),
		queryFn: ({ pageParam, signal }) =>
			runtime.runPromise(
				ApiClient.use((client) =>
					client.notes.list({
						query: {
							...(linkId === null ? {} : { link: linkId, limit: 100 }),
							...(pageParam === null ? {} : { cursor: pageParam })
						}
					})
				).pipe(
					Effect.catchTags({
						BadRequestProblem: () => Effect.fail(new NotesUnavailable()),
						InternalServerErrorProblem: () => Effect.fail(new NotesUnavailable()),
						HttpClientError: () => Effect.fail(new NotesUnavailable()),
						SchemaError: () => Effect.fail(new NotesUnavailable())
					})
				),
				{ signal }
			),
		initialPageParam: null as string | null,
		getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
		staleTime: 30 * 1000,
		refetchOnWindowFocus: true
	});
