import { assert, describe, it } from "vitest";
import { isKeys, keysOf, shortcutGroups, type ShortcutId, shortcuts } from "./shortcuts.ts";

const press = (key: string, more: Partial<KeyboardEventInit> = {}) =>
	new KeyboardEvent("keydown", { key, ...more });

describe("shortcuts", () => {
	it("match their own keys only", () => {
		assert.isTrue(isKeys(press("f"), "favorite"));
		assert.isFalse(isKeys(press("F", { shiftKey: true }), "favorite"));
		assert.isTrue(isKeys(press("F", { shiftKey: true }), "focus"));
		// Caps Lock types F without Shift.
		assert.isFalse(isKeys(press("F"), "focus"));
		assert.isTrue(isKeys(press("/", { shiftKey: true }), "search"));
		assert.isFalse(isKeys(press("Enter"), "saveNote"));
		assert.isTrue(isKeys(press("Enter", { metaKey: true }), "saveNote"));
		assert.isTrue(isKeys(press("Enter", { ctrlKey: true }), "saveNote"));
	});

	it("are written for the platform", () => {
		assert.strictEqual(keysOf("focus"), "⇧F");
		assert.strictEqual(keysOf("saveNote", true), "⌘↵");
		assert.strictEqual(keysOf("saveNote", false), "Ctrl ↵");
	});

	it("never share keys within a group, and are all listed", () => {
		for (const [, ids] of shortcutGroups) {
			assert.strictEqual(new Set(ids.map((id) => keysOf(id))).size, ids.length);
		}
		assert.sameMembers(
			shortcutGroups.flatMap(([, ids]) => ids),
			Object.keys(shortcuts) as Array<ShortcutId>
		);
	});
});
