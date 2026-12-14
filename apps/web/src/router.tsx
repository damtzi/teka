import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { Predicate } from "effect";
import { sessionQuery } from "#features/auth/api/get-session.ts";
import { routeTree } from "./route-tree.gen.ts";

// The API answered 401: the session ended, such as by signing out in another tab. Refetching
// the session and rerunning the route guards puts the sign-in page back.
const onError = (error: Error) => {
	if (Predicate.isTagged(error, "Unauthorized")) {
		void queryClient
			.invalidateQueries({ queryKey: sessionQuery.queryKey })
			.then(() => router.invalidate());
	}
};

export const queryClient = new QueryClient({
	queryCache: new QueryCache({ onError }),
	mutationCache: new MutationCache({ onError }),
	// The errors are typed, so retrying a 401 or a bad cursor only delays the message. The
	// "Try again" buttons retry instead.
	defaultOptions: { queries: { retry: false } }
});

export const router = createRouter({
	routeTree,
	context: { queryClient },
	defaultPendingComponent: () => <p>Loading…</p>,
	// A route guard couldn't load the session.
	defaultErrorComponent: () => <p role="alert">Couldn’t reach Teka. Reload to try again.</p>
});

declare module "@tanstack/react-router" {
	interface Register {
		router: typeof router;
	}
}
