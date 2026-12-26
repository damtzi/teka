import type { QueryClient } from "@tanstack/react-query";
import type { AnyRouter } from "@tanstack/react-router";
import { clearDrafts } from "#features/notes/api/drafts.ts";
import { forgetReadingPreferences } from "#features/settings/api/reading-preferences.ts";
import { sessionQuery } from "./get-session.ts";

declare module "@tanstack/react-router" {
	interface HistoryState {
		/** The sign-in page says that the account was deleted (ADR 14). */
		readonly accountDeleted?: true;
	}
}

/** Refetches the session and reruns the route guards, which show the outcome. */
export const refreshSession = async (queryClient: QueryClient, router: AnyRouter) => {
	await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
	await router.invalidate();
};

/**
 * The account is gone, deleted here or in another tab: shows the sign-in page and forgets what this browser
 * held of it. Safe to repeat, as the tab that deletes hears it from the server too.
 */
export const leaveDeletedAccount = async (
	queryClient: QueryClient,
	router: AnyRouter,
	userId: string
) => {
	const session = queryClient.getQueryData(sessionQuery.queryKey);
	// Heard before, or someone else has signed in since.
	if (session?.user.id !== userId) return;
	queryClient.setQueryData(sessionQuery.queryKey, null);
	await router.navigate({ to: "/sign-in", state: { accountDeleted: true }, replace: true });
	queryClient.removeQueries({ queryKey: ["links", userId] });
	clearDrafts();
	forgetReadingPreferences(userId);
};
