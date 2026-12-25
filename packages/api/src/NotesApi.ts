import {
	InvalidCursor,
	LinkId,
	LinkNotFound,
	NewNote,
	Note,
	NoteId,
	NoteIdTaken,
	NoteNotFound,
	NotesPage,
	NoteText
} from "@teka/domain";
import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api";
import { Authentication } from "./Authentication.ts";

// Notes are their own resource (ADR 11).
export class NotesApi extends HttpApiGroup.make("notes")
	.add(
		// All notes, or one link's with `?link=`. The cursor belongs to the list it came from.
		HttpApiEndpoint.get("list", "/", {
			query: {
				link: Schema.optionalKey(LinkId),
				cursor: Schema.optionalKey(Schema.String),
				limit: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 })))
			},
			success: NotesPage,
			error: InvalidCursor.pipe(HttpApiSchema.status(400))
		}),
		HttpApiEndpoint.post("add", "/", {
			payload: NewNote,
			success: Note.pipe(HttpApiSchema.status(201)),
			error: [
				LinkNotFound.pipe(HttpApiSchema.status(404)),
				NoteIdTaken.pipe(HttpApiSchema.status(409))
			]
		}),
		HttpApiEndpoint.patch("edit", "/:id", {
			params: { id: NoteId },
			payload: Schema.Struct({ text: NoteText }),
			success: Note,
			error: NoteNotFound.pipe(HttpApiSchema.status(404))
		}),
		HttpApiEndpoint.delete("remove", "/:id", {
			params: { id: NoteId },
			success: HttpApiSchema.NoContent
		})
	)
	.middleware(Authentication)
	.prefix("/notes") {}
