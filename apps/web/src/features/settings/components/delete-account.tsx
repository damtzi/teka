import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { Predicate, Redacted } from "effect";
import { useId, useState, type FormEvent } from "react";
import { Button } from "#components/ui/button.tsx";
import { ConfirmDialog } from "#components/ui/confirm-dialog.tsx";
import { Field, FieldError, FieldLabel } from "#components/ui/field.tsx";
import { Input } from "#components/ui/input.tsx";
import { SettingsRow } from "#components/ui/settings-row.tsx";
import { Auth } from "#features/auth/api/auth.ts";
import { leaveDeletedAccount } from "#features/auth/api/end-session.ts";
import { runtime } from "#lib/runtime.ts";

// About the password, so it goes under the field.
const passwordErrorOf = (error: unknown) =>
	Predicate.isTagged(error, "WrongPassword")
		? "Wrong password."
		: Predicate.isTagged(error, "TooManyTries")
			? "Too many tries. Wait a minute and try again."
			: undefined;

// Asks for the password, deletes the account and shows the sign-in page (ADR 14). Paper: "Settings, delete
// account" and "Settings – states".
export function DeleteAccount({ userId }: { readonly userId: string }) {
	const id = useId();
	const queryClient = useQueryClient();
	const router = useRouter();
	const [open, setOpen] = useState(false);
	const [password, setPassword] = useState("");
	const remove = useMutation({
		mutationFn: () =>
			runtime.runPromise(Auth.use((auth) => auth.deleteAccount(Redacted.make(password)))),
		onSuccess: () => leaveDeletedAccount(queryClient, router, userId)
	});
	const passwordError = passwordErrorOf(remove.error);
	const confirm = () => {
		if (password !== "" && !remove.isPending) remove.mutate();
	};
	return (
		<SettingsRow
			label="Delete account"
			description="Delete your account and everything in it. This can’t be undone."
		>
			<Button
				variant="destructive"
				size="sm"
				className="max-md:h-9"
				onClick={() => {
					setPassword("");
					remove.reset();
					setOpen(true);
				}}
			>
				Delete account
			</Button>
			<ConfirmDialog
				open={open}
				onOpenChange={setOpen}
				title="Delete your account?"
				description="All your links, notes, folders and tags are deleted with it. This can’t be undone. Export your library first if you want a copy."
				confirm="Delete account"
				canConfirm={password !== ""}
				working={remove.isPending}
				workingLabel="Deleting…"
				error={
					remove.isError && passwordError === undefined
						? "Couldn’t delete your account. Try again."
						: undefined
				}
				onConfirm={confirm}
			>
				<form
					onSubmit={(event: FormEvent) => {
						event.preventDefault();
						confirm();
					}}
				>
					<Field data-invalid={passwordError !== undefined || undefined}>
						<FieldLabel htmlFor={id}>Password</FieldLabel>
						<Input
							id={id}
							type="password"
							autoComplete="current-password"
							value={password}
							readOnly={remove.isPending}
							aria-invalid={passwordError !== undefined || undefined}
							aria-describedby={passwordError === undefined ? undefined : `${id}-error`}
							onChange={(event) => {
								setPassword(event.target.value);
								remove.reset();
							}}
							className="max-md:h-10"
						/>
						<FieldError id={`${id}-error`}>{passwordError}</FieldError>
					</Field>
				</form>
			</ConfirmDialog>
		</SettingsRow>
	);
}
