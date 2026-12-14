import { sessionQuery } from "#queries/get-session";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { AuthForm } from "../auth/components/auth-form.tsx";

export const Route = createFileRoute("/sign-in")({
	beforeLoad: async ({ context }) => {
		if ((await context.queryClient.fetchQuery(sessionQuery)) !== null) {
			throw redirect({ to: "/" });
		}
	},
	component: AuthForm
});
