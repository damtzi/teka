import { sessionQuery } from "#features/auth/api/get-session.ts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Redacted } from "effect";
import { Bookmark, Check, CircleAlert } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Alert, AlertDescription, AlertTitle } from "#components/ui/alert.tsx";
import { Button } from "#components/ui/button.tsx";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "#components/ui/field.tsx";
import { Input } from "#components/ui/input.tsx";
import { runtime } from "#lib/runtime.ts";
import { Auth } from "#features/auth/api/auth.ts";

const copy = {
	signIn: {
		title: "Welcome back",
		switchPrompt: "New to Teka?",
		switchLabel: "Create an account",
		switchTo: "/sign-up",
		submit: "Sign in"
	},
	signUp: {
		title: "Create your library",
		switchPrompt: "Already have an account?",
		switchLabel: "Sign in",
		switchTo: "/sign-in",
		submit: "Create account"
	}
} as const;

// The sign-in and sign-up pages: one form, with a name field when signing up.
export function AuthForm({ mode }: { readonly mode: "signIn" | "signUp" }) {
	const [name, setName] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const queryClient = useQueryClient();
	const navigate = useNavigate();
	const deleted = useRouterState({ select: ({ location }) => location.state.accountDeleted });

	// Signs in or up. Either way the session is refetched, and the home page's guard lets the
	// user in once it holds one.
	const authenticate = useMutation({
		mutationFn: () =>
			runtime.runPromise(
				Auth.use((auth) =>
					mode === "signUp"
						? auth.signUp({ name, email, password: Redacted.make(password) })
						: auth.signIn({ email, password: Redacted.make(password) })
				)
			),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
			await navigate({ to: "/" });
		}
	});

	// The browser checks the fields first (`required`, `type="email"`, `minLength`).
	const submit = (event: FormEvent) => {
		event.preventDefault();
		if (!authenticate.isPending) authenticate.mutate();
	};

	const signUp = mode === "signUp";
	const submitting = authenticate.isPending;
	const text = copy[mode];
	return (
		<main className="flex min-h-svh flex-col items-center justify-center bg-surface-page p-6">
			<form onSubmit={submit} className="flex w-full max-w-90 flex-col gap-6">
				<header className="flex flex-col items-center gap-2 text-center">
					<Bookmark aria-hidden className="size-6" />
					<h1 className="text-xl font-semibold tracking-tight">{text.title}</h1>
					<FieldDescription className="text-center">
						{text.switchPrompt} <Link to={text.switchTo}>{text.switchLabel}</Link>
					</FieldDescription>
				</header>
				{deleted && (
					<Alert>
						<Check />
						<AlertTitle>Your account was deleted</AlertTitle>
						<AlertDescription>Your library is gone from Teka.</AlertDescription>
					</Alert>
				)}
				<FieldGroup>
					{signUp && (
						<Field>
							<FieldLabel htmlFor="name">Name</FieldLabel>
							<Input
								id="name"
								name="name"
								autoComplete="name"
								placeholder="Ada Lovelace"
								required
								value={name}
								disabled={submitting}
								onChange={(event) => setName(event.target.value)}
							/>
						</Field>
					)}
					<Field>
						<FieldLabel htmlFor="email">Email</FieldLabel>
						<Input
							id="email"
							name="email"
							type="email"
							autoComplete="email"
							placeholder="you@example.com"
							required
							value={email}
							disabled={submitting}
							onChange={(event) => setEmail(event.target.value)}
						/>
					</Field>
					<Field>
						<FieldLabel htmlFor="password">Password</FieldLabel>
						<Input
							id="password"
							name="password"
							type="password"
							autoComplete={signUp ? "new-password" : "current-password"}
							// better-auth's default minimum.
							minLength={8}
							required
							value={password}
							disabled={submitting}
							onChange={(event) => setPassword(event.target.value)}
						/>
						{signUp && <FieldDescription>At least 8 characters.</FieldDescription>}
					</Field>
				</FieldGroup>
				{/* `Auth` fails with `AuthRejected` only, whose message is meant for the user. */}
				{authenticate.isError && (
					<Alert variant="destructive">
						<CircleAlert />
						<AlertTitle>{authenticate.error.message}</AlertTitle>
					</Alert>
				)}
				{/* A vertical Field stretches its children, so the Button fills the column. */}
				<Field>
					<Button type="submit" size="lg" disabled={submitting}>
						{text.submit}
					</Button>
				</Field>
			</form>
		</main>
	);
}
