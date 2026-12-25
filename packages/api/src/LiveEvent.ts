import { FetchStatus, LinkId } from "@teka/domain";
import { Schema } from "effect";

// What the server pushes over `GET /api/live` (ADR 9). Thin: it says what changed, never the data,
// and the web app refetches through the HTTP API. A message the client can't decode means
// "something changed": it refetches every link, so new kinds of event need no version field.

/** A link was saved, retried or settled. `status` is its status at the time. */
export class LinkChanged extends Schema.TaggedClass<LinkChanged>()("LinkChanged", {
	id: LinkId,
	status: FetchStatus
}) {}

/** A note on this link was added, edited or deleted (ADR 11). */
export class NoteChanged extends Schema.TaggedClass<NoteChanged>()("NoteChanged", {
	linkId: LinkId
}) {}

export const LiveEvent = Schema.Union([LinkChanged, NoteChanged]);
export type LiveEvent = typeof LiveEvent.Type;

/** A message on the socket: JSON text. */
export const LiveMessage = Schema.fromJsonString(LiveEvent);

/** The paths of the socket and its keep-alive. The server answers `pong` without waking up. */
export const livePath = "/api/live";
export const livePing = "ping";
export const livePong = "pong";
