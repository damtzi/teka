import { Effect, Option, Schema } from "effect";
import { useSyncExternalStore } from "react";

// The two reading switches, kept in this browser for each user (ADR 14). Another tab follows at once,
// through the browser's `storage` event.

const on = Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(true)));
const ReadingPreferences = Schema.Struct({
	/** Clicking a link opens the reader, not the original site. */
	openInReader: on,
	/** From lg up, the notes and details panel is open when a link opens. */
	showDetails: on
});
export type ReadingPreferences = typeof ReadingPreferences.Type;

const defaults: ReadingPreferences = { openInReader: true, showDetails: true };
const decode = Schema.decodeUnknownOption(Schema.fromJsonString(ReadingPreferences));

const keyOf = (userId: string) => `teka:reading:${userId}`;

// What was read or set last, so React gets the same object until something changes. It also keeps the
// choice while the page is open when the browser refuses to store anything.
const known = new Map<string, ReadingPreferences>();
const listeners = new Set<() => void>();
const notify = () => {
	for (const listener of listeners) listener();
};

const read = (userId: string): ReadingPreferences => {
	const current = known.get(userId);
	if (current) return current;
	let stored: string | null = null;
	try {
		stored = localStorage.getItem(keyOf(userId));
	} catch {
		// Storage is off.
	}
	// Something else in its place counts as nothing stored.
	const preferences = Option.getOrElse(decode(stored), () => defaults);
	known.set(userId, preferences);
	return preferences;
};

export const setReadingPreferences = (userId: string, changes: Partial<ReadingPreferences>) => {
	const next = { ...read(userId), ...changes };
	known.set(userId, next);
	try {
		localStorage.setItem(keyOf(userId), JSON.stringify(next));
	} catch {
		// Full, or off: it lasts until a reload.
	}
	notify();
};

/** After deleting the account. */
export const forgetReadingPreferences = (userId: string) => {
	known.delete(userId);
	try {
		localStorage.removeItem(keyOf(userId));
	} catch {
		// Storage is off, so nothing is there.
	}
};

const onStorage = (event: StorageEvent) => {
	// `null`: everything was cleared.
	if (event.key !== null && !event.key.startsWith(keyOf(""))) return;
	known.clear();
	notify();
};

const subscribe = (listener: () => void) => {
	if (listeners.size === 0) window.addEventListener("storage", onStorage);
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
		if (listeners.size === 0) window.removeEventListener("storage", onStorage);
	};
};

export const useReadingPreferences = (userId: string) =>
	useSyncExternalStore(subscribe, () => read(userId));
