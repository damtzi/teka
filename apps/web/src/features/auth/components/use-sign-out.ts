import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { Auth } from "#features/auth/api/auth.ts";
import { refreshSession } from "#features/auth/api/end-session.ts";
import { runtime } from "#lib/runtime.ts";

// Sign out, from the account menu and from Settings.
export function useSignOut() {
	const queryClient = useQueryClient();
	const router = useRouter();
	return useMutation({
		mutationFn: () => runtime.runPromise(Auth.use((auth) => auth.signOut)),
		// The guard refetches the session and shows the outcome: still signed in, signed out,
		// or unreachable.
		onSettled: () => refreshSession(queryClient, router)
	});
}
