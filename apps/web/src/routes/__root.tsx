import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, Outlet } from "@tanstack/react-router";
import { Toaster } from "#components/ui/sonner.tsx";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
	component: () => (
		<>
			<Outlet />
			{/* The one Toaster, for confirmations such as "Link saved" (sonner.meta.ts). */}
			<Toaster />
		</>
	)
});
