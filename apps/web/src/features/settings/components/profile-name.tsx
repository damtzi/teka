import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { UserName, userNameMaxLength } from "@teka/domain";
import { Option, Schema } from "effect";
import { LoaderCircle } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "#components/ui/button.tsx";
import { Field, FieldError, FieldLabel } from "#components/ui/field.tsx";
import { Input } from "#components/ui/input.tsx";
import { Auth } from "#features/auth/api/auth.ts";
import { refreshSession } from "#features/auth/api/end-session.ts";
import { runtime } from "#lib/runtime.ts";

const decode = Schema.decodeUnknownOption(UserName);

// The user's name, saved with the Button or Enter. Paper: "Settings – states".
export function ProfileName({ name }: { readonly name: string }) {
	const id = useId();
	const queryClient = useQueryClient();
	const router = useRouter();
	const [typed, setTyped] = useState(name);
	const rename = useMutation({
		mutationFn: (next: UserName) => runtime.runPromise(Auth.use((auth) => auth.rename(next))),
		onSuccess: async (_done, next) => {
			setTyped(next);
			toast("Name saved");
			// The sidebar shows it too.
			await refreshSession(queryClient, router);
		}
	});
	const next = Option.getOrNull(decode(typed));
	const error =
		typed.trim() === "" && name !== ""
			? "Enter a name."
			: rename.isError
				? "Couldn’t save your name. Try again."
				: undefined;
	const submit = (event: FormEvent) => {
		event.preventDefault();
		if (next !== null && next !== name && !rename.isPending) rename.mutate(next);
	};
	return (
		<form onSubmit={submit}>
			<Field data-invalid={error !== undefined || undefined}>
				<FieldLabel htmlFor={id}>Name</FieldLabel>
				<div className="flex items-center gap-2">
					<Input
						id={id}
						name="name"
						autoComplete="name"
						maxLength={userNameMaxLength}
						value={typed}
						// Not disabled: that would drop the focus.
						readOnly={rename.isPending}
						aria-invalid={error !== undefined || undefined}
						aria-describedby={error === undefined ? undefined : `${id}-error`}
						onChange={(event) => {
							setTyped(event.target.value);
							// The error was about the name sent before.
							rename.reset();
						}}
						className="max-md:h-10"
					/>
					<Button
						type="submit"
						variant="secondary"
						className="max-md:h-9"
						disabled={rename.isPending || next === null || next === name}
					>
						{rename.isPending && <LoaderCircle data-icon="inline-start" className="animate-spin" />}
						{rename.isPending ? "Saving…" : "Save"}
					</Button>
				</div>
				<FieldError id={`${id}-error`}>{error}</FieldError>
			</Field>
		</form>
	);
}
