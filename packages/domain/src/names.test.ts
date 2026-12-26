import { assert, describe, it } from "@effect/vitest";
import { Option, Schema } from "effect";
import { folderNameKey, FolderName, folderNameMaxLength } from "./Folder.ts";
import { TagName, tagNameMaxLength } from "./Tag.ts";
import { UserName, userNameMaxLength } from "./User.ts";

const tag = Schema.decodeUnknownOption(TagName);
const folder = Schema.decodeUnknownOption(FolderName);

describe("TagName", () => {
	it.each([
		["Design", "design"],
		["Über", "über"],
		["  #Local   First ", "local first"],
		["# CRDT", "crdt"],
		["c#", "c#"],
		// The same letter as one character and as two.
		["u\u0308ber", "über"]
	])("%s → %s", (input, expected) => {
		assert.strictEqual(Option.getOrNull(tag(input)), expected);
	});

	it.each(["", "  ", "#", "a".repeat(tagNameMaxLength + 1)])("refuses %j", (input) => {
		assert.isTrue(Option.isNone(tag(input)));
	});
});

describe("FolderName", () => {
	it("keeps the name as typed, on one line", () => {
		assert.strictEqual(Option.getOrNull(folder("  Reading \n list ")), "Reading list");
	});

	it.each(["", "  ", "a".repeat(folderNameMaxLength + 1)])("refuses %j", (input) => {
		assert.isTrue(Option.isNone(folder(input)));
	});

	it("compares names without case", () => {
		assert.strictEqual(folderNameKey("Über Design"), folderNameKey(" über  design"));
	});
});

describe("UserName", () => {
	const user = Schema.decodeUnknownOption(UserName);

	it("keeps the name as typed, on one line", () => {
		assert.strictEqual(Option.getOrNull(user("  Ada \n Lovelace ")), "Ada Lovelace");
	});

	it.each(["", "  ", "a".repeat(userNameMaxLength + 1)])("refuses %j", (input) => {
		assert.isTrue(Option.isNone(user(input)));
	});
});
