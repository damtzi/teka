import { queryOptions } from "@tanstack/react-query";
import { Auth } from "../auth/services/auth.ts";
import { runtime } from "../runtime.ts";

// Who is signed in, or `null`. Fails with `SessionUnavailable`.
export const sessionQuery = queryOptions({
	queryKey: ["session"],
	queryFn: ({ signal }) =>
		runtime.runPromise(
			Auth.use((auth) => auth.getSession),
			{ signal }
		),
	// Only signing in or out changes it, and both invalidate it.
	staleTime: 5 * 60 * 1000
});
