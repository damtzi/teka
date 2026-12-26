import { Folder, Hash } from "lucide-react";
import type { GroupKind } from "#features/groups/api/group-view.ts";

// How folders and tags read in the app.

export const groupIcon = { folder: Folder, tag: Hash } as const;

export const groupText = {
	folder: {
		plural: "Folders",
		create: "New folder",
		placeholder: "Folder name",
		find: "Find or create a folder…",
		loadFailed: "Couldn’t load your folders.",
		emptyTitle: "This folder is empty",
		emptyDescription: "Open a link and choose this folder in its details, or save a new link here.",
		goneTitle: "Folder not found",
		goneDescription: "It may have been deleted. Its links are still in your library."
	},
	tag: {
		plural: "Tags",
		create: "New tag",
		placeholder: "Tag name",
		find: "Find or create a tag…",
		loadFailed: "Couldn’t load your tags.",
		emptyTitle: "No links with this tag",
		emptyDescription: "Open a link and add this tag in its details.",
		goneTitle: "Tag not found",
		goneDescription: "It may have been deleted. Its links are still in your library."
	}
} as const satisfies Record<GroupKind, unknown>;

/** What deleting does to the links. */
export const deleteTextOf = (kind: GroupKind, links: number) => {
	const final = "This can’t be undone.";
	if (links === 0) return `No links ${kind === "folder" ? "are in it" : "have it"}. ${final}`;
	const count = links === 1 ? "1 link" : `${links} links`;
	if (kind === "folder") {
		return `Its ${count} ${links === 1 ? "stays" : "stay"} in your library, without a folder. ${final}`;
	}
	return `It comes off ${count}. The links stay in your library. ${final}`;
};
