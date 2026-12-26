import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type Folder as FolderData, FolderId } from "@teka/domain";
import { Folder, X } from "lucide-react";
import { toast } from "sonner";
import { NamePicker } from "#components/ui/name-picker.tsx";
import {
	createGroupMutation,
	groupNameKey,
	groupsQuery,
	toGroupName
} from "#features/groups/api/groups.ts";
import { groupText } from "./group-text.tsx";

type Choice = Pick<FolderData, "id" | "name">;
const noFolder = "none";

// Chooses one folder, or No folder, or makes a new one: in a link's details and in the save form. A new
// folder is created first and then chosen. Paper: "Details panel – states".
export function FolderPicker({
	userId,
	selected,
	sheet = false,
	onPick,
	onDone
}: {
	readonly userId: string;
	readonly selected: FolderId | null;
	/** In a phone's bottom sheet. */
	readonly sheet?: boolean;
	readonly onPick: (folder: Choice | null) => void;
	/** Something was chosen: close it. */
	readonly onDone: () => void;
}) {
	const { data: folders = [] } = useQuery(groupsQuery(userId, "folder"));
	const { mutateAsync: create } = useMutation(
		createGroupMutation(useQueryClient(), userId, "folder")
	);
	return (
		<NamePicker
			label={groupText.folder.plural}
			placeholder={groupText.folder.find}
			sheet={sheet}
			options={folders.map(({ id, name }) => ({ id, name, icon: <Folder /> }))}
			last={{ id: noFolder, name: "No folder", icon: <X /> }}
			selected={[selected ?? noFolder]}
			keyOf={(name) => groupNameKey("folder", name)}
			toName={(name) => toGroupName("folder", name)}
			onPick={(id) => {
				const folder = folders.find((other) => other.id === id);
				onPick(folder ? { id: FolderId.make(folder.id), name: folder.name } : null);
				onDone();
			}}
			onCreate={(name) => {
				onDone();
				create(name).then(
					(folder) => onPick({ id: FolderId.make(folder.id), name: folder.name }),
					() => void toast(`Couldn’t create “${name}”. Try again.`)
				);
			}}
		/>
	);
}
