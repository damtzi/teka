import { Context, type Effect } from "effect";
import type { UserId } from "./Link.ts";
import type { Tag, TagId, TagName, TagNameTaken, TagNotFound } from "./Tag.ts";

/** The tags themselves. `Links` puts them on links and takes them off. */
export class Tags extends Context.Service<
	Tags,
	{
		/** All of the user's tags, by name. */
		readonly list: (userId: UserId) => Effect.Effect<ReadonlyArray<Tag>>;
		readonly create: (input: {
			readonly userId: UserId;
			readonly name: TagName;
		}) => Effect.Effect<Tag, TagNameTaken>;
		readonly rename: (input: {
			readonly userId: UserId;
			readonly id: TagId;
			readonly name: TagName;
		}) => Effect.Effect<Tag, TagNotFound | TagNameTaken>;
		/** Its links stay, without it. Safe to repeat: a tag already gone is fine. */
		readonly remove: (input: {
			readonly userId: UserId;
			readonly id: TagId;
		}) => Effect.Effect<void>;
	}
>()("@teka/domain/Tags") {}
