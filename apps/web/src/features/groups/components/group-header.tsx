import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { LinkId } from "@teka/domain";
import { Ellipsis, Pencil, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "#components/ui/button.tsx";
import { ConfirmDialog } from "#components/ui/confirm-dialog.tsx";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger
} from "#components/ui/dropdown-menu.tsx";
import { NameField } from "#components/ui/name-field.tsx";
import type { GroupRef } from "#features/groups/api/group-view.ts";
import {
	groupNameErrorOf,
	groupNameMaxLength,
	groupsQuery,
	removeGroupMutation,
	renameGroupMutation,
	toGroupName
} from "#features/groups/api/groups.ts";
import { linkSearch } from "#features/links/components/link-view.ts";
import { deleteTextOf, groupIcon } from "./group-text.tsx";

// The header of a folder's or tag's list: its name, how many links it has, and a `…` menu to rename it in
// place or delete it, which asks first (ADR 12). Paper: "List – states" and "Delete – states".
export function GroupHeader({
	userId,
	group: { kind, id },
	openId
}: {
	readonly userId: string;
	readonly group: GroupRef;
	/** The link open beside it, which stays open when the folder or tag is deleted. */
	readonly openId: LinkId | undefined;
}) {
	const queryClient = useQueryClient();
	const navigate = useNavigate();
	const { data: groups } = useQuery(groupsQuery(userId, kind));
	const group = groups?.find((other) => other.id === id);
	const rename = useMutation(renameGroupMutation(queryClient, userId, kind));
	const remove = useMutation(removeGroupMutation(queryClient, userId, kind));
	const [renaming, setRenaming] = useState(false);
	// The closing menu gives the focus back to its Button, which would take it from the name field.
	const toField = useRef(false);
	const [asking, setAsking] = useState(false);
	const Icon = groupIcon[kind];

	const stop = () => {
		setRenaming(false);
		rename.reset();
	};
	const save = (typed: string) => {
		const name = toGroupName(kind, typed);
		if (name === null || name === group?.name) return stop();
		rename.mutate({ id, name }, { onSuccess: stop });
	};
	const confirmDelete = () =>
		remove.mutate(id, {
			onSuccess: () =>
				openId === undefined
					? navigate({ to: "/" })
					: navigate({
							to: "/links/$linkId",
							params: { linkId: openId },
							search: linkSearch("home"),
							replace: true
						})
		});

	if (renaming && group) {
		return (
			<header className="flex min-h-14 shrink-0 items-center py-2 pr-2 pl-4 md:min-h-12">
				<h1 className="sr-only">{group.name}</h1>
				<NameField
					className="flex-1"
					label={`Rename ${kind}`}
					icon={<Icon />}
					initial={group.name}
					maxLength={groupNameMaxLength[kind]}
					lowercase={kind === "tag"}
					saving={rename.isPending}
					error={
						rename.error === null
							? undefined
							: groupNameErrorOf(kind, rename.error, rename.variables?.name ?? "")
					}
					onSave={save}
					onCancel={stop}
				/>
			</header>
		);
	}

	return (
		<header className="flex h-12 shrink-0 items-center gap-2 pr-0.5 pl-4 md:pr-2">
			<Icon aria-hidden className="size-4 shrink-0 text-content-secondary" />
			<div className="flex min-w-0 flex-1 items-baseline gap-2">
				<h1 className="truncate text-sm font-semibold">
					{group?.name ?? (kind === "folder" ? "Folder" : "Tag")}
				</h1>
				{group && <span className="text-xs text-content-tertiary">{group.linkCount}</span>}
			</div>
			{group && (
				<>
					<DropdownMenu>
						<DropdownMenuTrigger
							render={<Button variant="ghost" size="icon-touch" />}
							aria-label={`More for “${group.name}”`}
						>
							<Ellipsis />
						</DropdownMenuTrigger>
						<DropdownMenuContent
							align="end"
							className="w-45"
							finalFocus={() => {
								const keep = toField.current;
								toField.current = false;
								return !keep;
							}}
						>
							<DropdownMenuItem
								className="max-md:h-9"
								onClick={() => {
									toField.current = true;
									setRenaming(true);
								}}
							>
								<Pencil />
								Rename
							</DropdownMenuItem>
							<DropdownMenuItem
								variant="destructive"
								className="max-md:h-9"
								onClick={() => {
									remove.reset();
									setAsking(true);
								}}
							>
								<Trash2 />
								Delete {kind}
							</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>
					<ConfirmDialog
						open={asking}
						onOpenChange={setAsking}
						title={`Delete “${group.name}”?`}
						description={deleteTextOf(kind, group.linkCount)}
						confirm={`Delete ${kind}`}
						workingLabel="Deleting…"
						working={remove.isPending}
						error={remove.isError ? `Couldn’t delete the ${kind}. Try again.` : undefined}
						onConfirm={confirmDelete}
					/>
				</>
			)}
		</header>
	);
}

/** The header when the folder or tag doesn't exist. */
export function MissingGroupHeader({ kind }: { readonly kind: GroupRef["kind"] }) {
	const Icon = groupIcon[kind];
	return (
		<header className="flex h-12 shrink-0 items-center gap-2 px-4">
			<Icon aria-hidden className="size-4 text-content-secondary" />
			<h1 className="text-sm font-semibold">{kind === "folder" ? "Folder" : "Tag"}</h1>
		</header>
	);
}
