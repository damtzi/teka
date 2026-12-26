import { useQuery } from "@tanstack/react-query";
import { TagId } from "@teka/domain";
import { SecureRandom } from "effect/crypto";
import { Hash } from "lucide-react";
import { useState } from "react";
import { NamePicker } from "#components/ui/name-picker.tsx";
import { groupNameKey, groupsQuery, toGroupName } from "#features/groups/api/groups.ts";
import type { TagOn } from "#features/links/api/place-link.ts";
import { groupText } from "./group-text.tsx";

// Puts tags on a link and takes them off. It stays open, to change several; the link's tags come first, in
// the order from when it opened, so rows don't move under the pointer. Paper: "Details panel – states".
export function TagPicker({
	userId,
	selected,
	sheet = false,
	onAdd,
	onRemove
}: {
	readonly userId: string;
	readonly selected: ReadonlyArray<TagId>;
	/** In a phone's bottom sheet. */
	readonly sheet?: boolean;
	readonly onAdd: (tag: TagOn) => void;
	readonly onRemove: (tag: TagOn) => void;
}) {
	const { data: tags = [] } = useQuery(groupsQuery(userId, "tag"));
	const [first] = useState<ReadonlyArray<string>>(selected);
	const isFirst = (id: string) => first.includes(id);
	const sorted = [
		...tags.filter(({ id }) => isFirst(id)),
		...tags.filter(({ id }) => !isFirst(id))
	];
	return (
		<NamePicker
			label={groupText.tag.plural}
			placeholder={groupText.tag.find}
			sheet={sheet}
			options={sorted.map(({ id, name }) => ({ id, name, icon: <Hash /> }))}
			selected={selected}
			keyOf={(name) => groupNameKey("tag", name)}
			toName={(name) => toGroupName("tag", name)}
			onPick={(id) => {
				const tag = tags.find((other) => other.id === id);
				if (tag === undefined) return;
				const on = { id: TagId.make(tag.id), name: tag.name };
				if (selected.includes(on.id)) onRemove(on);
				else onAdd(on);
			}}
			// Its own id until the server has one.
			onCreate={(name) => onAdd({ id: TagId.make(SecureRandom.uuidV7Unsafe()), name })}
		/>
	);
}
