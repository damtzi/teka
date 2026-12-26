import { QueryClient } from "@tanstack/react-query";
import { afterEach, assert, beforeEach, describe, it, vi } from "vitest";
import { applyLiveMessage, backoff, openLiveConnection } from "./live-updates.ts";

const id = "019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d3e";
const other = "019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d3f";

// A query client with the list, two links and one article loaded, all fresh.
const loaded = () => {
	const client = new QueryClient();
	for (const key of [
		["links", "alice", "list", "home"],
		["links", "alice", "list", "favorites"],
		["links", "alice", "link", id],
		["links", "alice", "link", id, "content"],
		["links", "alice", "link", other],
		["links", "alice", "folders"],
		["links", "alice", "tags"],
		["links", "alice", "notes", "all"],
		["links", "alice", "notes", id],
		["links", "alice", "notes", other],
		["links", "bob"]
	])
		client.setQueryData(key, {});
	return client;
};

const stale = (client: QueryClient) =>
	client
		.getQueryCache()
		.getAll()
		.filter((query) => query.isStale())
		.map((query) => query.queryKey.join("/"))
		.toSorted();

describe("applyLiveMessage", () => {
	it("marks the lists, the counts, the link and its article stale, nothing else", async () => {
		const client = loaded();
		await applyLiveMessage(
			client,
			"alice",
			JSON.stringify({ _tag: "LinkChanged", id, status: "ready" })
		);
		assert.deepStrictEqual(stale(client), [
			"links/alice/folders",
			`links/alice/link/${id}`,
			`links/alice/link/${id}/content`,
			"links/alice/list/favorites",
			"links/alice/list/home",
			"links/alice/notes/all",
			"links/alice/tags"
		]);
	});

	it("marks the link's notes, the Notes page and the lists' counts stale for a note", async () => {
		const client = loaded();
		await applyLiveMessage(client, "alice", JSON.stringify({ _tag: "NoteChanged", linkId: id }));
		assert.deepStrictEqual(stale(client), [
			"links/alice/list/favorites",
			"links/alice/list/home",
			`links/alice/notes/${id}`,
			"links/alice/notes/all"
		]);
	});

	it("marks the folders, the lists and every open link stale for a folder, not the articles", async () => {
		const client = loaded();
		await applyLiveMessage(client, "alice", JSON.stringify({ _tag: "FolderChanged", id }));
		assert.deepStrictEqual(stale(client), [
			"links/alice/folders",
			`links/alice/link/${id}`,
			`links/alice/link/${other}`,
			"links/alice/list/favorites",
			"links/alice/list/home"
		]);
	});

	it("marks every link of the user stale for a message it doesn't know", async () => {
		const client = loaded();
		await applyLiveMessage(client, "alice", JSON.stringify({ _tag: "SomethingChanged" }));
		assert.notInclude(stale(client), "links/bob");
		assert.include(stale(client), `links/alice/link/${other}`);
	});
});

describe("backoff", () => {
	it("doubles from 1 second, with jitter, up to 30 seconds", () => {
		assert.strictEqual(
			backoff(0, () => 1),
			1000
		);
		assert.strictEqual(
			backoff(3, () => 1),
			8000
		);
		assert.strictEqual(
			backoff(3, () => 0),
			4000
		);
		assert.strictEqual(
			backoff(10, () => 1),
			30_000
		);
	});
});

// A socket the test opens, closes and talks through.
class FakeSocket extends EventTarget {
	sent: Array<string> = [];
	closedWith: number | null = null;
	send(data: string) {
		this.sent.push(data);
	}
	close(code: number) {
		this.closedWith = code;
	}
	open() {
		this.dispatchEvent(new Event("open"));
	}
	drop() {
		this.dispatchEvent(new Event("close"));
	}
	receive(data: string) {
		this.dispatchEvent(new MessageEvent("message", { data }));
	}
}

describe("openLiveConnection", () => {
	let sockets: Array<FakeSocket>;
	let messages: Array<unknown>;
	let reconnects: number;
	const open = () =>
		openLiveConnection({
			url: "ws://teka.test/api/live",
			makeSocket: () => {
				const socket = new FakeSocket();
				sockets.push(socket);
				return socket as unknown as WebSocket;
			},
			onMessage: (data) => messages.push(data),
			onReconnect: () => reconnects++
		});

	beforeEach(() => {
		vi.useFakeTimers();
		vi.spyOn(Math, "random").mockReturnValue(1);
		sockets = [];
		messages = [];
		reconnects = 0;
	});
	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it("passes messages on, and catches up only after a reconnect", () => {
		const connection = open();
		sockets[0]!.open();
		sockets[0]!.receive("hello");
		assert.deepStrictEqual(messages, ["hello"]);
		assert.strictEqual(reconnects, 0);

		sockets[0]!.drop();
		vi.advanceTimersByTime(999);
		assert.strictEqual(sockets.length, 1);
		vi.advanceTimersByTime(1);
		assert.strictEqual(sockets.length, 2);
		sockets[1]!.open();
		assert.strictEqual(reconnects, 1);
		connection.close();
	});

	it("backs off while the server refuses, and starts over once connected", () => {
		const connection = open();
		sockets[0]!.drop();
		vi.advanceTimersByTime(1000);
		sockets[1]!.drop();
		vi.advanceTimersByTime(1999);
		assert.strictEqual(sockets.length, 2);
		vi.advanceTimersByTime(1);
		sockets[2]!.open();
		sockets[2]!.drop();
		vi.advanceTimersByTime(1000);
		assert.strictEqual(sockets.length, 4);
		connection.close();
	});

	it("pings every 30 seconds while open, and keeps the pongs to itself", () => {
		const connection = open();
		sockets[0]!.open();
		vi.advanceTimersByTime(60_000);
		assert.deepStrictEqual(sockets[0]!.sent, ["ping", "ping"]);
		sockets[0]!.receive("pong");
		assert.deepStrictEqual(messages, []);
		connection.close();
	});

	it("reconnects at once when the browser is back online", () => {
		const connection = open();
		sockets[0]!.drop();
		window.dispatchEvent(new Event("online"));
		assert.strictEqual(sockets.length, 2);
		connection.close();
	});

	it("closes for good", () => {
		const connection = open();
		sockets[0]!.open();
		connection.close();
		assert.strictEqual(sockets[0]!.closedWith, 1000);
		sockets[0]!.drop();
		vi.advanceTimersByTime(60_000);
		assert.strictEqual(sockets.length, 1);
	});
});
