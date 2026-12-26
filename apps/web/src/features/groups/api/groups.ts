import { mutationOptions, queryOptions, type QueryClient } from "@tanstack/react-query";
import {
	type Folder,
	FolderId,
	folderNameKey,
	folderNameMaxLength,
	oneLine,
	type Tag,
	TagId,
	tagNameMaxLength,
	toTagName
} from "@teka/domain";
import { Effect, Predicate, Schema } from "effect";
import { linkListsKey } from "#features/links/api/list-links.ts";
import { ApiClient } from "#lib/api-client.ts";
import { runtime } from "#lib/runtime.ts";
import type { GroupKind } from "./group-view.ts";

// The user's folders and tags: the sidebar's lists, and creating, renaming and deleting (ADR 12).

export type Group = Folder | Tag;

// The network or the Worker is down.
export class GroupUnavailable extends Schema.TaggedError<GroupUnavailable>()(
	"GroupUnavailable",
	{}
) {}

const unavailable = {
	BadRequestProblem: () => Effect.fail(new GroupUnavailable()),
	InternalServerErrorProblem: () => Effect.fail(new GroupUnavailable()),
	HttpClientError: () => Effect.fail(new GroupUnavailable()),
	SchemaError: () => Effect.fail(new GroupUnavailable())
} as const;

export const groupsKey = (userId: string, kind: GroupKind) =>
	["links", userId, `${kind}s`] as const;

const listGroups = Effect.fnUntraced(function* (kind: GroupKind) {
	const { folders, tags } = yield* ApiClient;
	const groups: ReadonlyArray<Group> =
		kind === "folder" ? yield* folders.list() : yield* tags.list();
	return groups;
}, Effect.catchTags(unavailable));

const byName = (a: Group, b: Group) =>
	a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true });

/** All folders or all tags, alphabetical, with how many links each has. */
export const groupsQuery = (userId: string, kind: GroupKind) =>
	queryOptions({
		queryKey: groupsKey(userId, kind),
		queryFn: ({ signal }) => runtime.runPromise(listGroups(kind), { signal }),
		select: (groups: ReadonlyArray<Group>) => groups.toSorted(byName),
		// The server pushes changes (ADR 9).
		staleTime: 30 * 1000,
		refetchOnWindowFocus: true
	});

/** The name as it would be stored, or `null` when it can't be one. */
export const toGroupName = (kind: GroupKind, text: string) => {
	const name = kind === "folder" ? oneLine(text) : toTagName(text);
	const max = groupNameMaxLength[kind];
	return name === "" || name.length > max ? null : name;
};
export const groupNameMaxLength = { folder: folderNameMaxLength, tag: tagNameMaxLength } as const;

/** What makes two names the same. */
export const groupNameKey = (kind: GroupKind, text: string) =>
	kind === "folder" ? folderNameKey(text) : toTagName(text);

const place = (queryClient: QueryClient, userId: string, kind: GroupKind, group: Group) =>
	queryClient.setQueryData(groupsQuery(userId, kind).queryKey, (groups) =>
		groups ? [...groups.filter((other) => other.id !== group.id), group] : groups
	);

const createGroup = Effect.fnUntraced(function* (kind: GroupKind, name: string) {
	const { folders, tags } = yield* ApiClient;
	const group: Group =
		kind === "folder"
			? yield* folders.create({ payload: { name } })
			: yield* tags.create({ payload: { name } });
	return group;
}, Effect.catchTags(unavailable));

const renameGroup = Effect.fnUntraced(function* (kind: GroupKind, id: string, name: string) {
	const { folders, tags } = yield* ApiClient;
	const group: Group =
		kind === "folder"
			? yield* folders.rename({ params: { id: FolderId.make(id) }, payload: { name } })
			: yield* tags.rename({ params: { id: TagId.make(id) }, payload: { name } });
	return group;
}, Effect.catchTags(unavailable));

const removeGroup = (kind: GroupKind, id: string) =>
	ApiClient.use((client) =>
		kind === "folder"
			? client.folders.remove({ params: { id: FolderId.make(id) } })
			: client.tags.remove({ params: { id: TagId.make(id) } })
	).pipe(Effect.catchTags(unavailable));

// These wait for the server: it can refuse a name, and what the user typed should not disappear.

const refresh = async (queryClient: QueryClient, userId: string, kind: GroupKind, group: Group) => {
	// An answer already on its way would be from before the change.
	await queryClient.cancelQueries({ queryKey: groupsKey(userId, kind) });
	place(queryClient, userId, kind, group);
	void queryClient.invalidateQueries({ queryKey: groupsKey(userId, kind) });
};

export const createGroupMutation = (queryClient: QueryClient, userId: string, kind: GroupKind) =>
	mutationOptions({
		mutationFn: (name: string) => runtime.runPromise(createGroup(kind, name)),
		onSuccess: (group) => refresh(queryClient, userId, kind, group)
	});

export const renameGroupMutation = (queryClient: QueryClient, userId: string, kind: GroupKind) =>
	mutationOptions({
		mutationFn: ({ id, name }: { readonly id: string; readonly name: string }) =>
			runtime.runPromise(renameGroup(kind, id, name)),
		onSuccess: (group) => refresh(queryClient, userId, kind, group)
	});

export const removeGroupMutation = (queryClient: QueryClient, userId: string, kind: GroupKind) =>
	mutationOptions({
		mutationFn: (id: string) => runtime.runPromise(removeGroup(kind, id)),
		onSuccess: async (_done, id) => {
			await queryClient.cancelQueries({ queryKey: groupsKey(userId, kind) });
			queryClient.setQueryData(groupsQuery(userId, kind).queryKey, (groups) =>
				groups?.filter((group) => group.id !== id)
			);
			queryClient.removeQueries({ queryKey: [...linkListsKey(userId), `${kind}-${id}`] });
			// Its links are no longer in it.
			void queryClient.invalidateQueries({ queryKey: ["links", userId] });
		}
	});

/** Why creating or renaming failed, for under the field. */
export const groupNameErrorOf = (kind: GroupKind, error: unknown, name: string) => {
	if (Predicate.isTagged(error, "FolderNameTaken") || Predicate.isTagged(error, "TagNameTaken")) {
		return `You already have a ${kind} called “${name}”.`;
	}
	if (Predicate.isTagged(error, "FolderNotFound") || Predicate.isTagged(error, "TagNotFound")) {
		return `This ${kind} was deleted.`;
	}
	return "Couldn’t save the name. Try again.";
};
