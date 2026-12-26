import type { QueryClient } from "@tanstack/react-query";
import {
	AccountDeleted,
	FolderChanged,
	LinkChanged,
	LinkRemoved,
	livePath,
	LiveMessage,
	livePing,
	livePong,
	NoteChanged
} from "@teka/api";
import type { LinkId } from "@teka/domain";
import { Option, Schema } from "effect";
import { groupsKey } from "#features/groups/api/groups.ts";
import type { GroupKind } from "#features/groups/api/group-view.ts";
import { isRemovingNote } from "#features/notes/api/change-note.ts";
import { noteListKey } from "#features/notes/api/list-notes.ts";
import { getLinkKey } from "./get-link.ts";
import { linkListsKey } from "./list-links.ts";
import { forgetLink, isRemovingLink } from "./remove-link.ts";
import { isUpdating, isUpdatingLink } from "./update-link.ts";

// The server's pushes: a link, a note, a folder or a tag changed (ADR 9, 11, 12). Messages carry no data: each one marks the right
// queries stale and they refetch through the HTTP API. Pushes are sent once and a closed socket
// misses them, so every reconnect refetches all of the user's links instead.

const decode = Schema.decodeUnknownOption(LiveMessage);

/** Whether a message says that the account is gone (ADR 14). */
export const isAccountDeleted = (data: unknown) =>
	Option.exists(decode(data), (event) => event instanceof AccountDeleted);

/** Marks what a message changed as stale; active queries refetch, the others on their next use. */
export const applyLiveMessage = (queryClient: QueryClient, userId: string, data: unknown) => {
	const event = decode(data);
	if (Option.isNone(event) || event.value instanceof AccountDeleted) {
		// A kind of event this build doesn't know: assume any link changed. A deleted account isn't handled
		// here (`useLiveUpdates`).
		return queryClient.invalidateQueries({ queryKey: ["links", userId] });
	}
	if (event.value instanceof LinkRemoved) {
		// This tab's own delete does the same once the reader has moved on.
		if (isRemovingLink(event.value.id)) return Promise.resolve();
		return forgetLink(queryClient, userId, event.value.id);
	}
	// The same for notes, while this tab's own delete or undo is on its way.
	const refetchNotes = (linkId: LinkId | null) =>
		!isRemovingNote(queryClient, userId) &&
		queryClient.invalidateQueries({ queryKey: noteListKey(userId, linkId) });
	if (event.value instanceof NoteChanged) {
		return Promise.all([
			refetchNotes(event.value.linkId),
			refetchNotes(null),
			// The rows' counts.
			!isUpdating(queryClient, userId) &&
				queryClient.invalidateQueries({ queryKey: linkListsKey(userId) })
		]);
	}
	// The sidebar's lists. Skipped while this tab's own changes are on their way, like the lists of
	// links.
	const refetchGroups = (kind: GroupKind) =>
		!isUpdating(queryClient, userId) &&
		queryClient.invalidateQueries({ queryKey: groupsKey(userId, kind) });
	if (!(event.value instanceof LinkChanged)) {
		// A folder or tag was created, renamed or deleted, which can change any link, not its article.
		return Promise.all([
			refetchGroups(event.value instanceof FolderChanged ? "folder" : "tag"),
			!isUpdating(queryClient, userId) &&
				queryClient.invalidateQueries({ queryKey: linkListsKey(userId) }),
			queryClient.invalidateQueries({
				queryKey: ["links", userId, "link"],
				predicate: ({ queryKey }) => queryKey.length === 4 && !isUpdatingLink(queryKey[3] as LinkId)
			})
		]);
	}
	const { id } = event.value;
	// While this tab's own favorite or archive change is on its way, a refetch could bring back rows
	// from before it. Those changes refetch the lists and their link when the last one is done.
	return Promise.all([
		// The lists: a new link, a row's status, excerpt and reading time, or a link that moved.
		!isUpdating(queryClient, userId) &&
			queryClient.invalidateQueries({ queryKey: linkListsKey(userId) }),
		// The link, and under it its article (a Retry can change it).
		!isUpdatingLink(id) && queryClient.invalidateQueries({ queryKey: getLinkKey(userId, id) }),
		// How many links each folder and tag has.
		refetchGroups("folder"),
		refetchGroups("tag"),
		// The Notes page shows the title, which comes with the article.
		refetchNotes(null)
	]);
};

/** Waits before reconnect attempt `n` (from 0): 1 s, 2 s, 4 s … up to 30 s, with jitter. */
export const backoff = (attempt: number, random = Math.random) =>
	Math.round(Math.min(30_000, 1000 * 2 ** attempt) * (0.5 + random() / 2));

const pingEvery = 30_000;

export interface LiveConnectionOptions {
	readonly onMessage: (data: unknown) => void;
	/** After a reconnect, not the first connect: messages may have been missed. */
	readonly onReconnect: () => void;
	/** For tests. */
	readonly makeSocket?: (url: string) => WebSocket;
	readonly url?: string;
}

/**
 * Keeps one WebSocket to `/api/live` open until `close()`. Reconnects with backoff when it drops,
 * at once when the browser comes back online or the tab becomes visible. Sends a ping every 30
 * seconds so proxies don't drop a quiet connection; Cloudflare answers it without waking the
 * Durable Object.
 */
export const openLiveConnection = (options: LiveConnectionOptions) => {
	const url =
		options.url ??
		`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}${livePath}`;
	const makeSocket = options.makeSocket ?? ((target: string) => new WebSocket(target));

	let socket: WebSocket | null = null;
	let attempt = 0;
	let opened = false;
	let closed = false;
	let retry: ReturnType<typeof setTimeout> | undefined;
	let ping: ReturnType<typeof setInterval> | undefined;

	const connect = () => {
		clearTimeout(retry);
		retry = undefined;
		const current = makeSocket(url);
		socket = current;
		current.addEventListener("open", () => {
			attempt = 0;
			if (opened) options.onReconnect();
			opened = true;
			ping = setInterval(() => current.send(livePing), pingEvery);
		});
		// The keep-alive's answer is not an event (it would read as an unknown one).
		current.addEventListener("message", (event) => {
			if (event.data !== livePong) options.onMessage(event.data);
		});
		// A refused upgrade (signed out, a deploy) closes without opening: it backs off too.
		current.addEventListener("close", () => {
			clearInterval(ping);
			if (socket !== current || closed) return;
			socket = null;
			retry = setTimeout(connect, backoff(attempt++));
		});
	};

	// Back online or back in view: try now rather than at the end of the backoff.
	const wake = () => {
		if (closed || socket !== null || document.visibilityState === "hidden") return;
		attempt = 0;
		connect();
	};
	window.addEventListener("online", wake);
	document.addEventListener("visibilitychange", wake);

	connect();

	return {
		close: () => {
			closed = true;
			clearTimeout(retry);
			clearInterval(ping);
			window.removeEventListener("online", wake);
			document.removeEventListener("visibilitychange", wake);
			socket?.close(1000);
			socket = null;
		}
	};
};
