import { FetchStatus, FolderId, LinkId, TagId } from "@teka/domain";
import { Schema } from "effect";

// What the server pushes over `GET /api/live` (ADR 9). Thin: it says what changed, never the data,
// and the web app refetches through the HTTP API. A message the client can't decode means
// "something changed": it refetches every link, so new kinds of event need no version field.

/** A link was saved, changed, moved, tagged, retried or settled. `status` is its status at the time. */
export class LinkChanged extends Schema.TaggedClass<LinkChanged>()("LinkChanged", {
	id: LinkId,
	status: FetchStatus
}) {}

/** A link was deleted, with its article and notes (ADR 10). */
export class LinkRemoved extends Schema.TaggedClass<LinkRemoved>()("LinkRemoved", {
	id: LinkId
}) {}

/** A note on this link was added, edited or deleted (ADR 11). */
export class NoteChanged extends Schema.TaggedClass<NoteChanged>()("NoteChanged", {
	linkId: LinkId
}) {}

/** A folder was created, renamed or deleted, which empties the folder of its links (ADR 12). */
export class FolderChanged extends Schema.TaggedClass<FolderChanged>()("FolderChanged", {
	id: FolderId
}) {}

/** A tag was created by itself, renamed or deleted (ADR 12). */
export class TagChanged extends Schema.TaggedClass<TagChanged>()("TagChanged", {
	id: TagId
}) {}

/** The account was deleted, and the server closes the socket after this (ADR 14). */
export class AccountDeleted extends Schema.TaggedClass<AccountDeleted>()("AccountDeleted", {}) {}

export const LiveEvent = Schema.Union([
	LinkChanged,
	LinkRemoved,
	NoteChanged,
	FolderChanged,
	TagChanged,
	AccountDeleted
]);
export type LiveEvent = typeof LiveEvent.Type;

/** A message on the socket: JSON text. */
export const LiveMessage = Schema.fromJsonString(LiveEvent);

/** The paths of the socket and its keep-alive. The server answers `pong` without waking up. */
export const livePath = "/api/live";
export const livePing = "ping";
export const livePong = "pong";
