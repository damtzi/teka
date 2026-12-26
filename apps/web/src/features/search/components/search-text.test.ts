import { FolderId, Folder, type MarkedText, Tag, TagId } from "@teka/domain";
import { assert, describe, it } from "vitest";
import { findGroups, linkLines } from "./search-text.ts";

/** "Local-[first]" → "first" is a match. */
const parse = (text: string): MarkedText =>
	text
		.split(/(\[[^\]]*\])/)
		.filter((piece) => piece !== "")
		.map((piece) =>
			piece.startsWith("[")
				? { text: piece.slice(1, -1), match: true }
				: { text: piece, match: false }
		);
const show = (text: MarkedText) =>
	text.map((piece) => (piece.match ? `[${piece.text}]` : piece.text)).join("");

const lines = (found: {
	title?: string;
	address?: string;
	site?: string;
	author?: string;
	excerpt?: string;
}) => {
	const { title, detail } = linkLines({
		title: found.title ? parse(found.title) : null,
		address: parse(found.address ?? "example.com/a"),
		site: found.site ? parse(found.site) : null,
		author: found.author ? parse(found.author) : null,
		excerpt: found.excerpt ? parse(found.excerpt) : null
	});
	return [show(title), show(detail)];
};

describe("linkLines", () => {
	it("shows the site and author, and where else the match is when it is only there", () => {
		assert.deepStrictEqual(lines({ title: "[Eff]ect", author: "Ada", excerpt: "[Eff]orts" }), [
			"[Eff]ect",
			"example.com · Ada"
		]);
		assert.deepStrictEqual(lines({ title: "A", address: "ex[amp]le.com/x?y", author: "Ada" }), [
			"A",
			"ex[amp]le.com · Ada"
		]);
		assert.deepStrictEqual(lines({ title: "A", excerpt: "…an [eff]ort…" }), ["A", "…an [eff]ort…"]);
		assert.deepStrictEqual(lines({ title: "A", site: "The [Eff]ect", author: "Ada" }), [
			"A",
			"The [Eff]ect · Ada"
		]);
		assert.deepStrictEqual(lines({ title: "A", address: "example.com/[eff]ect" }), [
			"A",
			"example.com/[eff]ect"
		]);
	});

	it("shows the address of a link without a title, and cuts a match at the end of the site", () => {
		assert.deepStrictEqual(lines({ address: "exam[ple.com/a]b" }), [
			"exam[ple.com/a]b",
			"exam[ple.com]"
		]);
	});
});

const id = (n: number) => `019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d0${n}`;

const folder = (name: string, n: number) =>
	new Folder({ id: FolderId.make(id(n)), name, linkCount: 0 });

describe("findGroups", () => {
	it("finds by part of the name, in any case, those that start with it first, three at most", () => {
		const folders = ["About Work", "Homework", "work", "Work 2", "Design"].map(folder);
		assert.deepStrictEqual(
			findGroups("folder", folders, " WORK ").map(({ name }) => show(name)),
			["[work]", "[Work] 2", "About [Work]"]
		);
		assert.deepStrictEqual(findGroups("folder", folders, " "), []);
	});

	it("takes a tag with its #", () => {
		const tags = [new Tag({ id: TagId.make(id(1)), name: "js", linkCount: 0 })];
		assert.deepStrictEqual(show(findGroups("tag", tags, "#JS")[0]!.name), "[js]");
	});
});
