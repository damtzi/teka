import { Context, type Effect } from "effect";
import type { Folder, FolderId, FolderName, FolderNameTaken, FolderNotFound } from "./Folder.ts";
import type { UserId } from "./Link.ts";

export class Folders extends Context.Service<
	Folders,
	{
		/** All of the user's folders, by name. */
		readonly list: (userId: UserId) => Effect.Effect<ReadonlyArray<Folder>>;
		readonly create: (input: {
			readonly userId: UserId;
			readonly name: FolderName;
		}) => Effect.Effect<Folder, FolderNameTaken>;
		readonly rename: (input: {
			readonly userId: UserId;
			readonly id: FolderId;
			readonly name: FolderName;
		}) => Effect.Effect<Folder, FolderNotFound | FolderNameTaken>;
		/** Its links stay, with no folder. Safe to repeat: a folder already gone is fine. */
		readonly remove: (input: {
			readonly userId: UserId;
			readonly id: FolderId;
		}) => Effect.Effect<void>;
	}
>()("@teka/domain/Folders") {}
