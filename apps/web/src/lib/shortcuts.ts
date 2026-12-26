import { ignoreShortcut } from "./keyboard.ts";

// Every keyboard shortcut of the app, once: the key handlers, the tooltips and the list in Settings all read
// it. The search menu's own keys (arrows, Enter, Esc) are shown in the menu.

interface Shortcut {
	/** What it does, in the list. */
	readonly label: string;
	readonly group: "Anywhere" | "Links" | "Writing a note";
	/** `KeyboardEvent.key`. */
	readonly key: string;
	/** With ⌘ on a Mac, Ctrl elsewhere. */
	readonly command?: true;
	/** `true` with Shift, `"any"` with or without it. Without Shift when left out. */
	readonly shift?: true | "any";
}

export const shortcuts = {
	// On some keyboards `/` is typed with Shift.
	search: { label: "Search", group: "Anywhere", key: "/", shift: "any" },
	next: { label: "Next link", group: "Links", key: "j" },
	previous: { label: "Previous link", group: "Links", key: "k" },
	favorite: { label: "Favorite", group: "Links", key: "f" },
	archive: { label: "Archive", group: "Links", key: "e" },
	editTitle: { label: "Edit title", group: "Links", key: "r" },
	focus: { label: "Focus mode", group: "Links", key: "F", shift: true },
	close: {
		label: "Leave focus mode, or close the link",
		group: "Links",
		key: "Escape",
		shift: "any"
	},
	saveNote: { label: "Save", group: "Writing a note", key: "Enter", command: true, shift: "any" },
	cancelNote: { label: "Cancel", group: "Writing a note", key: "Escape", shift: "any" }
} as const satisfies Record<string, Shortcut>;
export type ShortcutId = keyof typeof shortcuts;

/** Whether a key press is this shortcut's keys. */
export const isKeys = (
	event: Pick<KeyboardEvent, "key" | "shiftKey" | "metaKey" | "ctrlKey">,
	id: ShortcutId
) => {
	const { key, command, shift }: Shortcut = shortcuts[id];
	return (
		event.key === key &&
		(command !== true || event.metaKey || event.ctrlKey) &&
		(shift === "any" || event.shiftKey === (shift === true))
	);
};

/** Whether a key press on the page is this shortcut: its keys, and not typing or in an open dialog. */
export const isShortcut = (event: KeyboardEvent, id: ShortcutId) =>
	isKeys(event, id) && !ignoreShortcut(event);

const isMac = /mac|iphone|ipad/i.test(navigator.userAgent);
const keyNames: Record<string, string> = { Escape: "esc", Enter: "↵" };

/** How the keys are written: "/", "⇧F", "esc", and "⌘↵" or "Ctrl ↵". */
export const keysOf = (id: ShortcutId, mac = isMac) => {
	const { key, command, shift }: Shortcut = shortcuts[id];
	return `${command ? (mac ? "⌘" : "Ctrl ") : ""}${shift === true ? "⇧" : ""}${keyNames[key] ?? key}`;
};

/** The shortcuts by group, in order. */
export const shortcutGroups = Object.entries(
	Object.groupBy(Object.keys(shortcuts) as Array<ShortcutId>, (id) => shortcuts[id].group)
) as ReadonlyArray<readonly [Shortcut["group"], ReadonlyArray<ShortcutId>]>;
