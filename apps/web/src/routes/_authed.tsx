import { sessionQuery } from "#features/auth/api/get-session.ts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
	createFileRoute,
	Outlet,
	redirect,
	useRouter,
	useRouterState,
	useSearch
} from "@tanstack/react-router";
import { useState } from "react";
import { AppSidebar } from "#components/ui/app-sidebar.tsx";
import { SidebarInset, SidebarProvider } from "#components/ui/sidebar.tsx";
import { TopBar } from "#components/ui/top-bar.tsx";
import { Auth } from "#features/auth/api/auth.ts";
import { groupOf } from "#features/groups/api/group-view.ts";
import { useLinkView } from "#features/links/components/link-view.ts";
import { SaveLink } from "#features/links/components/save-link.tsx";
import { useLiveUpdates } from "#features/links/components/use-live-updates.ts";
import { SidebarGroups } from "#features/groups/components/sidebar-groups.tsx";
import { SearchMenu } from "#features/search/components/search-menu.tsx";
import { runtime } from "#lib/runtime.ts";

// The pages that need an account, inside the app shell (DESIGN.md, Layout). Signed-out visitors
// go to the sign-in page. Focus mode (`?focus=1`, on an open link) hides the top bar and the sidebar,
// and the main panel fills the window. On phones an open link hides the top bar too: the reader's
// toolbar, with its back arrow, takes its place (DESIGN.md, Responsive).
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
	useLiveUpdates(session.user.id);
	const focus = useSearch({ strict: false }).focus === 1;
	const linkOpen = useRouterState({
		select: (state) => state.location.pathname.startsWith("/links/")
	});
	const group = groupOf(useLinkView());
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
		// The shell fills the window exactly; the panels inside scroll on their own.
		<SidebarProvider className="h-svh min-h-0 flex-col">
			{!focus && (
				<TopBar
					className={linkOpen ? "max-md:hidden" : undefined}
					onSearch={() => setSearchOpen(true)}
					// Keyed by user, so another account starts with an empty draft.
					action={
						<SaveLink
							key={session.user.id}
							userId={session.user.id}
							viewedFolder={group?.kind === "folder" ? group.id : null}
						/>
					}
				/>
			)}
			<div className="flex min-h-0 flex-1">
				{!focus && (
					<AppSidebar
						className="top-12"
						user={session.user}
						groups={<SidebarGroups key={session.user.id} userId={session.user.id} />}
						signingOut={signOut.isPending}
						onSignOut={() => signOut.mutate()}
					/>
				)}
				<SidebarInset full={focus}>
					<Outlet />
				</SidebarInset>
			</div>
			<SearchMenu userId={session.user.id} open={searchOpen} onOpenChange={setSearchOpen} />
		</SidebarProvider>
	);
}
