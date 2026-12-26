import { FolderId, TagId } from "@teka/domain";
import { Option, Schema } from "effect";

// Folders and tags are the sidebar's two groups, and work the same but for their names (ADR 12).

export type GroupKind = "folder" | "tag";

/** The list of a folder's or a tag's links. Also its name in `?in=`. */
export type GroupView = `folder-${string}` | `tag-${string}`;

export type GroupRef =
	| { readonly kind: "folder"; readonly id: FolderId }
	| { readonly kind: "tag"; readonly id: TagId };

const folderId = Schema.decodeUnknownOption(FolderId);
const tagId = Schema.decodeUnknownOption(TagId);

export const isGroupView = (view: unknown): view is GroupView =>
	typeof view === "string" && /^(folder|tag)-/.test(view);

/** Which folder or tag a list is of, or `undefined` for another list or a malformed id. */
export const groupOf = (view: string): GroupRef | undefined => {
	const [, kind, id] = /^(folder|tag)-(.+)$/.exec(view) ?? [];
	return kind === "folder"
		? Option.getOrUndefined(Option.map(folderId(id), (value) => ({ kind, id: value })))
		: kind === "tag"
			? Option.getOrUndefined(Option.map(tagId(id), (value) => ({ kind, id: value })))
			: undefined;
};
