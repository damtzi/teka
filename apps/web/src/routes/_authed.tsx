import { sessionQuery } from "#features/auth/api/get-session.ts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Outlet, redirect, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { AppSidebar } from "#components/ui/app-sidebar.tsx";
import { SidebarInset, SidebarProvider } from "#components/ui/sidebar.tsx";
import { TopBar } from "#components/ui/top-bar.tsx";
import { Auth } from "#features/auth/api/auth.ts";
import { SaveLink } from "#features/links/components/save-link.tsx";
import { SearchMenu } from "#features/search/components/search-menu.tsx";
import { runtime } from "#lib/runtime.ts";

// The pages that need an account, inside the app shell (DESIGN.md, Layout). Signed-out visitors
// go to the sign-in page.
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
	const [searchOpen, setSearchOpen] = useState(false);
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
		// The provider is a column: the top bar, then the sidebar and the main panel side by side.
		<SidebarProvider className="flex-col">
			<TopBar
				onSearch={() => setSearchOpen(true)}
				// Keyed by user, so another account starts with an empty draft.
				action={<SaveLink key={session.user.id} userId={session.user.id} />}
			/>
			<div className="flex min-h-0 flex-1">
				<AppSidebar
					className="top-12"
					user={session.user}
					signingOut={signOut.isPending}
					onSignOut={() => signOut.mutate()}
				/>
				<SidebarInset>
					<Outlet />
				</SidebarInset>
			</div>
			<SearchMenu open={searchOpen} onOpenChange={setSearchOpen} />
		</SidebarProvider>
	);
}
