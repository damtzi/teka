import { ArticleSummary, Link, LinkId } from "@teka/domain";
import { DateTime } from "effect";
import { assert, describe, it } from "vitest";
import { deleteTextOf, typedTitleOf } from "./link-text.ts";

const link = (noteCount: number, title: string | null = "Page title") =>
	new Link({
		id: LinkId.make("019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d3e"),
		url: new URL("https://example.com/a"),
		title: null,
		savedAt: DateTime.makeUnsafe("2026-12-22T10:00:00.000Z"),
		favoritedAt: null,
		archivedAt: null,
		status: title === null ? "blocked" : "ready",
		failure: null,
		article:
			title === null
				? null
				: new ArticleSummary({
						kind: "article",
						title,
						author: null,
						siteName: null,
						publishedAt: null,
						excerpt: null,
						readingMinutes: 1
					}),
		noteCount,
		folderId: null,
		tagIds: []
	});

describe("typedTitleOf", () => {
	it("is null for an empty title and for the page's own", () => {
		assert.strictEqual(typedTitleOf(link(0), "  My   title "), "My title");
		assert.isNull(typedTitleOf(link(0), "  "));
		assert.isNull(typedTitleOf(link(0), "Page title "));
		assert.isNull(typedTitleOf(link(0, null), "example.com/a"));
	});
});

describe("deleteTextOf", () => {
	it.each([
		[link(0), false, "Its article is deleted too. This can’t be undone."],
		[link(2), false, "Its article and 2 notes are deleted too. This can’t be undone."],
		[
			link(1),
			true,
			"Its article, 1 note and the note you’re writing are deleted too. This can’t be undone."
		],
		[link(0, null), false, "This can’t be undone."],
		[link(1, null), false, "Its 1 note is deleted too. This can’t be undone."],
		[link(3, null), false, "Its 3 notes are deleted too. This can’t be undone."],
		[link(0, null), true, "The note you’re writing is deleted too. This can’t be undone."]
	])("says what goes with it (%#)", (target, writingNote, text) => {
		assert.strictEqual(deleteTextOf(target, writingNote), text);
	});
});
