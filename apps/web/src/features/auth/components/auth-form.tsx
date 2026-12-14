import { sessionQuery } from "#features/auth/api/get-session.ts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Redacted } from "effect";
import { useState, type FormEvent } from "react";
import { runtime } from "#lib/runtime.ts";
import { Auth } from "#features/auth/api/auth.ts";

export function AuthForm() {
	const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
	const [name, setName] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const queryClient = useQueryClient();
	const navigate = useNavigate();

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
	return (
		<section>
			<h1>{signUp ? "Create an account" : "Sign in"}</h1>
			<form onSubmit={submit}>
				{signUp && (
					<label>
						Name{" "}
						<input
							name="name"
							autoComplete="name"
							required
							value={name}
							disabled={submitting}
							onChange={(event) => setName(event.target.value)}
						/>
					</label>
				)}
				<label>
					Email{" "}
					<input
						name="email"
						type="email"
						autoComplete="email"
						required
						value={email}
						disabled={submitting}
						onChange={(event) => setEmail(event.target.value)}
					/>
				</label>
				<label>
					Password{" "}
					<input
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
				</label>
				{/* `Auth` fails with `AuthRejected` only, whose message is meant for the user. */}
				{authenticate.isError && <p role="alert">{authenticate.error.message}</p>}
				<button type="submit" disabled={submitting}>
					{signUp ? "Create account" : "Sign in"}
				</button>
			</form>
			<button
				type="button"
				onClick={() => {
					setMode(signUp ? "signIn" : "signUp");
					authenticate.reset();
				}}
			>
				{signUp ? "I have an account" : "Create an account"}
			</button>
		</section>
	);
}
