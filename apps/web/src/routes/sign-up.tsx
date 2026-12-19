import { sessionQuery } from "#features/auth/api/get-session.ts";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { AuthForm } from "#features/auth/components/auth-form.tsx";

export const Route = createFileRoute("/sign-up")({
	beforeLoad: async ({ context }) => {
		if ((await context.queryClient.fetchQuery(sessionQuery)) !== null) {
			throw redirect({ to: "/" });
		}
	},
	component: () => <AuthForm mode="signUp" />
});
