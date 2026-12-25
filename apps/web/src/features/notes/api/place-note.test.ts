import type { InfiniteData } from "@tanstack/react-query";
import { LinkId, Note, NoteId, NoteLink, type NotesPage } from "@teka/domain";
import { DateTime } from "effect";
import { assert, describe, it } from "vitest";
import { placeNote } from "./place-note.ts";

// Notes written on Dec 1, 2, 3 …: `n` also ends the id.
const note = (n: number, day = n) =>
	new Note({
		id: NoteId.make(`019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d0${n}`),
		link: new NoteLink({
			id: LinkId.make("019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d3e"),
			url: new URL("https://example.com"),
			title: null
		}),
		text: `Note ${n}`,
		createdAt: DateTime.makeUnsafe(`2026-12-0${day}T10:00:00.000Z`),
		editedAt: null
	});
const pages = (more: boolean, ...all: ReadonlyArray<ReadonlyArray<Note>>) =>
	({
		pages: all.map((notes, i) => ({ notes, nextCursor: more || i < all.length - 1 ? "c" : null })),
		pageParams: all.map(() => null)
	}) satisfies InfiniteData<NotesPage>;
const texts = (data: InfiniteData<NotesPage>) =>
	data.pages.map((page) => page.notes.map((item) => item.text));

describe("placeNote", () => {
	it("puts a note back in order, across pages", () => {
		const list = pages(false, [note(5), note(3)], [note(2)]);
		assert.deepStrictEqual(texts(placeNote(list, note(4))), [
			["Note 5", "Note 4", "Note 3"],
			["Note 2"]
		]);
		assert.deepStrictEqual(texts(placeNote(list, note(1))), [
			["Note 5", "Note 3"],
			["Note 2", "Note 1"]
		]);
	});

	it("replaces the note it already has", () => {
		const list = pages(false, [note(3), note(2)]);
		assert.deepStrictEqual(texts(placeNote(list, note(2))), [["Note 3", "Note 2"]]);
	});

	it("puts the higher id first when times are equal, and fills an empty list", () => {
		assert.deepStrictEqual(texts(placeNote(pages(false, [note(1, 1)]), note(2, 1))), [
			["Note 2", "Note 1"]
		]);
		assert.deepStrictEqual(texts(placeNote(pages(false, []), note(1))), [["Note 1"]]);
	});

	it("leaves out a note that belongs to a page not loaded yet", () => {
		assert.deepStrictEqual(texts(placeNote(pages(true, [note(3)]), note(1))), [["Note 3"]]);
	});
});
