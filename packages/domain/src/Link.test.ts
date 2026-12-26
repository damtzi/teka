import { assert, describe, it } from "@effect/vitest";
import { Schema } from "effect";
import { Link, linkTitleMaxLength, NewLinkTitle, normalizeUrl } from "./Link.ts";

const decodeLink = Schema.decodeUnknownSync(Link);

const encodedLink = {
	_tag: "Link",
	id: "019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d3e",
	url: "https://example.com/a",
	title: "Example",
	savedAt: "2026-12-05T10:00:00.000Z",
	favoritedAt: null,
	archivedAt: null,
	status: "pending",
	failure: null,
	article: null,
	noteCount: 0,
	folderId: null,
	tagIds: []
};

const decodeTitle = (title: string) => decodeLink({ ...encodedLink, title }).title;

describe("normalizeUrl", () => {
	it.each([
		["https://Example.COM/Path", "https://example.com/Path"],
		["https://example.com/", "https://example.com"],
		["https://example.com/a/?q=1", "https://example.com/a?q=1"],
		["https://example.com/a#section", "https://example.com/a"],
		["https://example.com/a?utm_source=x&id=7&utm_medium=y", "https://example.com/a?id=7"],
		["https://example.com/?utm_campaign=z#top", "https://example.com"]
	])("%s → %s", (input, expected) => {
		assert.strictEqual(normalizeUrl(new URL(input)), expected);
	});
});

describe("Link", () => {
	it("decodes a valid link", () => {
		const link = decodeLink(encodedLink);
		assert.instanceOf(link.url, URL);
		assert.strictEqual(link.title, "Example");
	});

	it("rejects an id that is not a UUIDv7", () => {
		const v4 = "3b241101-e2bb-4255-8caf-4136c566a962";
		assert.throws(() => decodeLink({ ...encodedLink, id: v4 }));
	});

	it("rejects non-http URLs", () => {
		assert.throws(() => decodeLink({ ...encodedLink, url: "javascript:alert(1)" }));
	});

	it("trims the title and turns a blank one into null", () => {
		assert.strictEqual(decodeTitle("  Example  "), "Example");
		assert.isNull(decodeTitle("   "));
	});
});

describe("NewLinkTitle", () => {
	const decode = Schema.decodeUnknownSync(NewLinkTitle);

	it.each([
		["  My \n title  ", "My title"],
		["   ", null],
		[null, null]
	])("%j → %j", (typed, stored) => {
		assert.strictEqual(decode(typed), stored);
	});

	it("has a limit, which reading a stored title doesn't", () => {
		const longest = "a".repeat(linkTitleMaxLength);
		assert.strictEqual(decode(longest), longest);
		assert.throws(() => decode(`${longest}a`));
		assert.strictEqual(decodeTitle(`${longest}a`), `${longest}a`);
	});
});
