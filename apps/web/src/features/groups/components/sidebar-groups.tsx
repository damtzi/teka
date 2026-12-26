import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "#components/ui/button.tsx";
import { NameField } from "#components/ui/name-field.tsx";
import {
	SidebarGroup,
	SidebarGroupAction,
	SidebarGroupLabel,
	SidebarMenu,
	SidebarMenuBadge,
	SidebarMenuButton,
	SidebarMenuItem,
	useSidebar
} from "#components/ui/sidebar.tsx";
import { Skeleton } from "#components/ui/skeleton.tsx";
import type { GroupKind, GroupView } from "#features/groups/api/group-view.ts";
import {
	createGroupMutation,
	groupNameErrorOf,
	groupNameMaxLength,
	groupsQuery,
	toGroupName
} from "#features/groups/api/groups.ts";
import { useLinkView, viewLink } from "#features/links/components/link-view.ts";
import { groupIcon, groupText } from "./group-text.tsx";

// The sidebar's Folders and Tags, alphabetical, with how many links each has (ADR 12). `+` adds a row with a
// name field, and a new folder or tag opens at once. Paper: "Sidebar – states".
export function SidebarGroups({ userId }: { readonly userId: string }) {
	return (
		<>
			<Group userId={userId} kind="folder" />
			<Group userId={userId} kind="tag" />
		</>
	);
}

function Group({ userId, kind }: { readonly userId: string; readonly kind: GroupKind }) {
	const queryClient = useQueryClient();
	const navigate = useNavigate();
	const view = useLinkView();
	const { setOpenMobile } = useSidebar();
	const groups = useQuery(groupsQuery(userId, kind));
	const create = useMutation(createGroupMutation(queryClient, userId, kind));
	const [adding, setAdding] = useState(false);
	const text = groupText[kind];
	const Icon = groupIcon[kind];

	const stop = () => {
		setAdding(false);
		create.reset();
	};
	const save = (typed: string) => {
		const name = toGroupName(kind, typed);
		// Nothing left of it, such as a lone "#".
		if (name === null) return stop();
		create.mutate(name, {
			onSuccess: (group) => {
				stop();
				setOpenMobile(false);
				void navigate(viewLink(`${kind}-${group.id}`));
			}
		});
	};

	return (
		<SidebarGroup role="group" aria-label={text.plural}>
			<SidebarGroupLabel>{text.plural}</SidebarGroupLabel>
			<SidebarGroupAction
				aria-label={text.create}
				title={text.create}
				onClick={() => setAdding(true)}
			>
				<Plus />
			</SidebarGroupAction>
			{groups.isPending ? (
				<div role="status" aria-label={`Loading your ${kind}s`} className="flex flex-col gap-1">
					{["w-30", "w-22"].map((width) => (
						<div key={width} className="flex h-8 items-center px-2">
							<Skeleton className={`h-4 ${width}`} />
						</div>
					))}
				</div>
			) : groups.data === undefined ? (
				<div className="flex flex-col items-start gap-2 px-2 py-1">
					<p role="alert" className="text-sm text-danger">
						{text.loadFailed}
					</p>
					<Button variant="outline" size="sm" onClick={() => void groups.refetch()}>
						Try again
					</Button>
				</div>
			) : (
				<SidebarMenu>
					{groups.data.map((group) => {
						const groupView: GroupView = `${kind}-${group.id}`;
						return (
							<SidebarMenuItem key={group.id}>
								<SidebarMenuButton
									render={<Link {...viewLink(groupView)} onClick={() => setOpenMobile(false)} />}
									isActive={view === groupView}
									title={group.name}
								>
									<Icon />
									<span>{group.name}</span>
								</SidebarMenuButton>
								<SidebarMenuBadge>
									{group.linkCount}
									<span className="sr-only">
										{group.linkCount === 1 ? "\u00a0link" : "\u00a0links"}
									</span>
								</SidebarMenuBadge>
							</SidebarMenuItem>
						);
					})}
				</SidebarMenu>
			)}
			{adding && (
				<NameField
					className="my-0.5 ml-2"
					label={text.create}
					icon={<Icon />}
					placeholder={text.placeholder}
					maxLength={groupNameMaxLength[kind]}
					lowercase={kind === "tag"}
					saving={create.isPending}
					error={
						create.error === null
							? undefined
							: groupNameErrorOf(
									kind,
									create.error,
									toGroupName(kind, create.variables ?? "") ?? ""
								)
					}
					onSave={save}
					onCancel={stop}
				/>
			)}
		</SidebarGroup>
	);
}
