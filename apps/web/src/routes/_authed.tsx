import { sessionQuery } from "#features/auth/api/get-session.ts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Outlet, redirect, useRouter } from "@tanstack/react-router";
import { Auth } from "#features/auth/api/auth.ts";
import { runtime } from "#lib/runtime.ts";

// The pages that need an account. Signed-out visitors go to the sign-in page.
export const Route = createFileRoute("/_authed")({
	beforeLoad: async ({ context }) => {
		const session = await context.queryClient.fetchQuery(sessionQuery);
		if (session === null) {
			throw redirect({ to: "/sign-in" });
		}
		return { session };
	},
	component: Authed
});

function Authed() {
	const { session } = Route.useRouteContext();
	const queryClient = useQueryClient();
	const router = useRouter();
	const signOut = useMutation({
		mutationFn: () => runtime.runPromise(Auth.use((auth) => auth.signOut)),
		// The guard refetches the session and shows the outcome: still signed in, signed out,
		// or unreachable.
		onSettled: async () => {
			await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
			await router.invalidate();
		}
	});
	return (
		// p-4 stands in for the body padding the unstyled library had, until it is redesigned.
		<div className="p-4">
			<header>
				<p>Signed in as {session.user.email}</p>
				<button type="button" disabled={signOut.isPending} onClick={() => signOut.mutate()}>
					Sign out
				</button>
			</header>
			<Outlet />
		</div>
	);
}
