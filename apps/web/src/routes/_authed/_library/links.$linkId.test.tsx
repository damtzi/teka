import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { LinkId, NoteId } from "@teka/domain";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, assert, beforeEach, it, vi } from "vitest";
import { routeTree } from "../../../route-tree.gen.ts";

// The signed-in app at an address, over a fake Worker: the session, the list and `GET /links/:id`.

const links = [
	{
		_tag: "Link",
		id: "019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d3e",
		url: "https://www.inkandswitch.com/local-first/",
		title: "Local-first software",
		savedAt: "2026-12-22T10:00:00.000Z",
		favoritedAt: null,
		archivedAt: null,
		status: "ready",
		failure: null,
		article: {
			kind: "article",
			title: "Local-first software: You own your data",
			author: "Martin Kleppmann",
			siteName: "Ink & Switch",
			publishedAt: "2019-04-01",
			excerpt: "You own your data, in spite of the cloud.",
			readingMinutes: 32
		},
		noteCount: 0,
		folderId: null,
		tagIds: []
	},
	{
		_tag: "Link",
		id: "019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d3f",
		url: "https://developers.cloudflare.com/d1/",
		title: "Cloudflare D1 docs",
		savedAt: "2026-12-21T10:00:00.000Z",
		favoritedAt: null,
		archivedAt: null,
		status: "blocked",
		failure: "refused",
		article: null,
		noteCount: 0,
		folderId: null,
		tagIds: []
	}
];

// The stored article, with what DOMPurify must remove if the server ever let it through.
const content = {
	kind: "article",
	html: '<p>Cloud apps are popular.</p><img src="https://x.example/a.png" onerror="window.hacked = 1"><a href="javascript:alert(1)">bad</a>'
};

let requests: Array<string> = [];
// The user's notes, newest first, as the fake Worker keeps them.
interface StoredNote {
	id: string;
	linkId: string;
	text: string;
	createdAt: string;
	editedAt: string | null;
}
let notes: Array<StoredNote> = [];
const noteOf = ({ linkId, ...note }: StoredNote) => {
	const link = links.find((candidate) => candidate.id === linkId)!;
	return { _tag: "Note", ...note, link: { id: linkId, url: link.url, title: link.title } };
};
const notesApi = async (method: string, url: URL, body: () => Promise<Partial<StoredNote>>) => {
	const id = url.pathname.split("/")[3];
	if (method === "GET") {
		const link = url.searchParams.get("link");
		const listed = notes.filter((note) => link === null || note.linkId === link);
		return Response.json({ notes: listed.map(noteOf), nextCursor: null });
	}
	if (method === "DELETE") {
		notes = notes.filter((note) => note.id !== id);
		return new Response(null, { status: 204 });
	}
	const { restore, ...sent } = (await body()) as Partial<StoredNote> & {
		restore?: Pick<StoredNote, "createdAt" | "editedAt">;
	};
	const existing = notes.find((note) => note.id === (id ?? sent.id));
	const saved = {
		createdAt: "2026-12-24T12:00:00.000Z",
		editedAt: null,
		...existing,
		...(method === "PATCH" && { editedAt: "2026-12-24T13:00:00.000Z" }),
		...restore,
		...sent
	} as StoredNote;
	notes = [saved, ...notes.filter((note) => note.id !== saved.id)].toSorted((a, b) =>
		b.createdAt.localeCompare(a.createdAt)
	);
	return Response.json(noteOf(saved), { status: method === "POST" ? 201 : 200 });
};

// What the user changed on a link (PATCH), kept by the fake Worker. `down` makes a change fail.
let changed: Record<string, { favoritedAt?: string | null; archivedAt?: string | null }> = {};
let down = false;
const date = (on: boolean) => (on ? "2026-12-24T10:00:00.000Z" : null);
const stored = () => links.map((link) => ({ ...link, ...changed[link.id] }));

beforeEach(() => {
	requests = [];
	changed = {};
	notes = [];
	down = false;
	// jsdom doesn't scroll.
	Element.prototype.scrollIntoView = () => {};
	// jsdom has no matchMedia: every query fails, so this is a phone-sized window.
	vi.stubGlobal("matchMedia", (query: string) => ({
		matches: false,
		media: query,
		addEventListener: () => {},
		removeEventListener: () => {}
	}));
	vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
		const url = new URL(input instanceof Request ? input.url : String(input), "http://localhost");
		const method = input instanceof Request ? input.method : (init?.method ?? "GET");
		requests.push(method === "GET" ? url.pathname : `${method} ${url.pathname}`);
		if (url.pathname === `/api/links/${links[0]!.id}/content`) return Response.json(content);
		const refetch = url.pathname.match(/^\/api\/links\/(.+)\/fetch$/)?.[1];
		if (refetch !== undefined) {
			const link = links.find((candidate) => candidate.id === refetch)!;
			return Response.json({ ...link, status: "pending", failure: null }, { status: 202 });
		}
		if (url.pathname === "/api/auth/get-session") {
			return Response.json({ user: { id: "user-1", email: "ada@example.com", name: "Ada" } });
		}
		if (down && url.pathname.startsWith("/api/notes")) return new Response("Down", { status: 503 });
		if (url.pathname.startsWith("/api/notes")) {
			return notesApi(method, url, () => new Request(input, init).json());
		}
		if (method === "POST" && url.pathname === "/api/links") {
			return Response.json(
				{ _tag: "LinkAlreadySaved", linkId: links[0]!.id, archived: true },
				{ status: 409 }
			);
		}
		if (down && url.pathname.startsWith("/api/links")) return new Response("Down", { status: 503 });
		const view = url.pathname.match(/^\/api\/links(\/favorites|\/archived)?$/);
		if (view) {
			const inView = stored().filter((link) =>
				view[1] === "/favorites"
					? link.favoritedAt !== null
					: (link.archivedAt !== null) === (view[1] === "/archived")
			);
			return Response.json({ links: inView, nextCursor: null });
		}
		const id = url.pathname.match(/^\/api\/links\/(.+)$/)?.[1];
		if (method === "PATCH") {
			const body = await new Request(input, init).json();
			changed[id!] = {
				...changed[id!],
				...("favorited" in body && { favoritedAt: date(body.favorited) }),
				...("archived" in body && { archivedAt: date(body.archived) })
			};
		}
		const link = stored().find((candidate) => candidate.id === id);
		return link ? Response.json(link) : Response.json({ _tag: "LinkNotFound" }, { status: 404 });
	});
});

afterEach(() => {
	toast.dismiss();
	cleanup();
	vi.unstubAllGlobals();
});

const open = async (path: string) => {
	const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	const router = createRouter({
		routeTree,
		context: { queryClient },
		history: createMemoryHistory({ initialEntries: [path] })
	});
	render(
		<QueryClientProvider client={queryClient}>
			<RouterProvider router={router} />
		</QueryClientProvider>
	);
	return router;
};

it("shows not found for a malformed id, without asking the Worker", async () => {
	await open("/links/not-a-uuid");
	await screen.findByRole("heading", { name: "Link not found" });
	assert.notInclude(requests, "/api/links/not-a-uuid");
});

it("shows not found when the Worker answers 404", async () => {
	const missing = "019aef3c-7a10-7c3e-9d2b-000000000000";
	await open(`/links/${missing}`);
	await screen.findByRole("heading", { name: "Link not found" });
	assert.include(requests, `/api/links/${missing}`);
});

it("opens a link by its address", async () => {
	await open(`/links/${links[1]!.id}`);
	await screen.findByRole("heading", { name: "Cloudflare D1 docs" });
});

it("moves through the list with j and k, and closes with Esc", async () => {
	const router = await open("/");
	await screen.findByText("Local-first software");

	await act(async () => void fireEvent.keyDown(window, { key: "j" }));
	await screen.findByRole("heading", { name: "Local-first software" });

	await act(async () => void fireEvent.keyDown(window, { key: "j" }));
	await screen.findByRole("heading", { name: "Cloudflare D1 docs" });

	await act(async () => void fireEvent.keyDown(window, { key: "k" }));
	await screen.findByRole("heading", { name: "Local-first software" });

	await act(async () => void fireEvent.keyDown(window, { key: "Escape" }));
	assert.strictEqual(router.state.location.pathname, "/");
});

it("keeps focus mode in the URL and leaves it with Esc", async () => {
	const router = await open(`/links/${links[0]!.id}`);
	await screen.findByRole("heading", { name: "Local-first software" });

	await act(async () => void fireEvent.keyDown(window, { key: "F", shiftKey: true }));
	assert.deepStrictEqual(router.state.location.search, { focus: 1 });
	assert.isNull(screen.queryByRole("button", { name: "Search" }));

	// Next keeps focus mode on.
	await act(async () => void fireEvent.keyDown(window, { key: "j" }));
	await screen.findByRole("heading", { name: "Cloudflare D1 docs" });
	assert.deepStrictEqual(router.state.location.search, { focus: 1 });

	await act(async () => void fireEvent.keyDown(window, { key: "Escape" }));
	assert.deepStrictEqual(router.state.location.search, {});
	assert.strictEqual(router.state.location.pathname, `/links/${links[1]!.id}`);
});

it("shows the article, cleaned again in the browser", async () => {
	await open(`/links/${links[0]!.id}`);
	await screen.findByText("Cloud apps are popular.");
	const body = screen.getByText("Cloud apps are popular.").parentElement!;
	assert.notInclude(body.innerHTML, "onerror");
	assert.notInclude(body.innerHTML, "javascript:");
	// The author is in the list's row and the reader's byline.
	assert.isNotEmpty(screen.getAllByText("Martin Kleppmann", { exact: false }));
});

it("shows why a blocked link has no article, and retries it", async () => {
	await open(`/links/${links[1]!.id}`);
	await screen.findByText("developers.cloudflare.com blocked fetching");
	await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Retry" })));
	assert.include(requests, `POST /api/links/${links[1]!.id}/fetch`);
});

const press = (key: string) => act(async () => void fireEvent.keyDown(window, { key }));
const row = (name: string) => screen.queryByRole("link", { name: new RegExp(name) });

it("archives with e, moves to the next link, and undoes it", async () => {
	const router = await open(`/links/${links[0]!.id}`);
	await screen.findByRole("heading", { name: "Local-first software" });
	await screen.findByText("Cloudflare D1 docs");
	await press("e");
	await screen.findByRole("heading", { name: "Cloudflare D1 docs" });
	assert.strictEqual(router.state.location.pathname, `/links/${links[1]!.id}`);
	await vi.waitFor(() => assert.isNull(row("Local-first software")));

	fireEvent.click(await screen.findByRole("button", { name: "Undo" }));
	await vi.waitFor(() => assert.isNotNull(row("Local-first software")));
	await vi.waitFor(() => assert.isNull(changed[links[0]!.id]!.archivedAt));
	// Undo doesn't move the reader.
	assert.strictEqual(router.state.location.pathname, `/links/${links[1]!.id}`);
});

it("goes to the previous link after archiving the last, then to the empty list", async () => {
	const router = await open(`/links/${links[1]!.id}`);
	await screen.findByRole("heading", { name: "Cloudflare D1 docs" });
	await screen.findByText("Local-first software");
	await press("e");
	await screen.findByRole("heading", { name: "Local-first software" });
	await vi.waitFor(() => assert.isNull(row("Cloudflare D1 docs")));
	await press("e");
	await screen.findByText("No links yet");
	assert.strictEqual(router.state.location.pathname, "/");
});

it("puts the link back when archiving fails, and says so", async () => {
	await open(`/links/${links[0]!.id}`);
	await screen.findByRole("heading", { name: "Local-first software" });
	await screen.findByText("Cloudflare D1 docs");
	// The whole Worker: the refetch after the failed change fails too.
	down = true;
	await press("e");
	await screen.findByText("Couldn’t archive. Try again.");
	await vi.waitFor(() => assert.isAbove(requests.filter((r) => r === "/api/links").length, 1));
	await act(async () => {});
	assert.isNotNull(row("Local-first software"));
	assert.isNull(screen.queryByRole("button", { name: "Undo" }));
});

it("favorites with f, and shows the link in Favorites", async () => {
	const router = await open(`/links/${links[0]!.id}`);
	await screen.findByRole("heading", { name: "Local-first software" });
	await press("f");
	await vi.waitFor(() => assert.isNotNull(changed[links[0]!.id]?.favoritedAt));
	await screen.findByRole("button", { name: "Favorite", pressed: true });

	await act(() => router.navigate({ to: "/favorites" }));
	await screen.findByRole("heading", { name: "Favorites" });
	await vi.waitFor(() => assert.isNotNull(row("Local-first software")));
	assert.isNull(row("Cloudflare D1 docs"));
});

it("keeps the list a link was opened from in the address", async () => {
	changed[links[0]!.id] = { favoritedAt: "2026-12-24T10:00:00.000Z" };
	const router = await open("/favorites");
	fireEvent.click(await screen.findByRole("link", { name: /Local-first software/ }));
	await screen.findByRole("button", { name: "Focus mode" });
	assert.deepStrictEqual(router.state.location.search, { in: "favorites" });

	// Archiving keeps it open: it stays in Favorites.
	await press("e");
	await screen.findByText(/^Archived .+ at /);
	assert.strictEqual(router.state.location.pathname, `/links/${links[0]!.id}`);

	await press("Escape");
	await vi.waitFor(() => assert.strictEqual(router.state.location.pathname, "/favorites"));
});

// Notes. The window is phone-sized, so they are in the sheet.

const written = (n: number, linkId: string, text: string): StoredNote => ({
	id: `019aef3c-7a10-7c3e-9d2b-4f6a8b1c2e0${n}`,
	linkId,
	text,
	createdAt: `2026-12-2${n}T10:00:00.000Z`,
	editedAt: null
});
const openNotes = async (path: string) => {
	const router = await open(path);
	fireEvent.click(await screen.findByRole("button", { name: "Notes and details" }));
	return { router, field: (await screen.findByLabelText("New note")) as HTMLTextAreaElement };
};
const type = (field: HTMLElement, value: string) =>
	act(async () => void fireEvent.change(field, { target: { value } }));
const key = (field: HTMLElement, name: string, more = {}) =>
	act(async () => void fireEvent.keyDown(field, { key: name, ...more }));
const menu = async (item: string, at = 0) => {
	fireEvent.click(screen.getAllByRole("button", { name: "More for this note" })[at]!);
	fireEvent.click(await screen.findByRole("menuitem", { name: item }));
};

it("adds a note with ⌘Enter, and cancels with Esc without closing the sheet", async () => {
	const { field } = await openNotes(`/links/${links[0]!.id}`);
	act(() => field.focus());
	await type(field, "Never mind");
	await key(field, "Escape");
	assert.strictEqual(field.value, "");
	assert.isNotNull(screen.queryByRole("dialog", { name: "Notes" }));

	act(() => field.focus());
	await type(field, "Read it again");
	await key(field, "Enter", { metaKey: true });
	await screen.findByText("Read it again");
	assert.deepStrictEqual(
		notes.map((note) => [note.linkId, note.text]),
		[[links[0]!.id, "Read it again"]]
	);
	assert.strictEqual(field.value, "");
});

it("keeps the text when saving fails, also on another link, and saves it once", async () => {
	const { router, field } = await openNotes(`/links/${links[0]!.id}`);
	act(() => field.focus());
	await type(field, "Precious");
	down = true;
	await key(field, "Enter", { metaKey: true });
	await screen.findByText("Couldn’t save the note. Try again.");
	down = false;

	const visit = (id: string) =>
		act(() => router.navigate({ to: "/links/$linkId", params: { linkId: LinkId.make(id) } }));
	await visit(links[1]!.id);
	await vi.waitFor(() =>
		assert.strictEqual((screen.getByLabelText("New note") as HTMLTextAreaElement).value, "")
	);
	await visit(links[0]!.id);
	await vi.waitFor(() =>
		assert.strictEqual((screen.getByLabelText("New note") as HTMLTextAreaElement).value, "Precious")
	);
	fireEvent.click(screen.getByRole("button", { name: "Save" }));
	await vi.waitFor(() => assert.strictEqual(notes.length, 1));
});

it("edits a note in place", async () => {
	notes = [written(1, links[0]!.id, "Old")];
	await openNotes(`/links/${links[0]!.id}`);
	await screen.findByText("Old");
	await menu("Edit");
	const field = await screen.findByLabelText("Edit note");
	await type(field, "New");
	await key(field, "Enter", { ctrlKey: true });
	await screen.findByText("New");
	await screen.findByText(/· Edited$/);
	assert.strictEqual(notes[0]!.text, "New");
});

it("deletes a note and undoes it with its date, or puts it back when that fails", async () => {
	const note = written(1, links[0]!.id, "Keep me");
	notes = [note];
	await openNotes(`/links/${links[0]!.id}`);
	await screen.findByText("Keep me");
	await menu("Delete");
	await vi.waitFor(() => assert.strictEqual(notes.length, 0));
	assert.isNull(screen.queryByText("Keep me"));
	fireEvent.click(await screen.findByRole("button", { name: "Undo", hidden: true }));
	await screen.findByText("Keep me");
	await vi.waitFor(() => assert.deepStrictEqual(notes, [note]));

	down = true;
	await menu("Delete");
	await screen.findByText("Couldn’t delete the note. Try again.");
	assert.isNotNull(screen.queryByText("Keep me"));
});

it("opens a note from the Notes page, highlighted, and moves from note to note", async () => {
	notes = [
		written(3, links[0]!.id, "Third"),
		written(2, links[0]!.id, "Second"),
		written(1, links[1]!.id, "First")
	];
	const router = await open("/notes");
	await screen.findByRole("heading", { name: "Notes" });
	fireEvent.click(await screen.findByRole("link", { name: /Third/ }));
	const sheet = await screen.findByRole("dialog", { name: "Notes" });
	assert.deepStrictEqual(router.state.location.search, {
		in: "notes",
		note: NoteId.make(notes[0]!.id)
	});
	const highlighted = () => sheet.querySelector('[aria-current="true"]')?.textContent;
	await vi.waitFor(() => assert.include(highlighted(), "Third"));

	// Close the sheet: its keys come first.
	fireEvent.click(screen.getByRole("button", { name: "Close" }));
	await vi.waitFor(() => assert.isNull(screen.queryByRole("dialog")));
	await press("j");
	await vi.waitFor(() =>
		assert.deepStrictEqual(router.state.location.search, {
			in: "notes",
			note: NoteId.make(notes[1]!.id)
		})
	);
	assert.strictEqual(router.state.location.pathname, `/links/${links[0]!.id}`);
});

it("says when the note in the address is gone", async () => {
	await open(`/links/${links[0]!.id}?note=019aef3c-7a10-7c3e-9d2b-4f6a8b1c2e09`);
	await screen.findByText("That note was deleted.");
});

it("offers to open a link that is already saved, in the archive", async () => {
	changed[links[0]!.id] = { archivedAt: "2026-12-24T10:00:00.000Z" };
	const router = await open("/");
	fireEvent.click(await screen.findByRole("button", { name: "Save link" }));
	const url = (await screen.findByLabelText("Link")) as HTMLInputElement;
	fireEvent.change(url, { target: { value: links[0]!.url } });
	fireEvent.submit(url.form!);
	await screen.findByText("You already saved this link. It’s in your archive.");
	fireEvent.click(screen.getByText("Open in Archived"));
	await screen.findByRole("heading", { name: "Local-first software" });
	assert.deepStrictEqual(router.state.location.search, { in: "archived" });
	await vi.waitFor(() => assert.isNull(screen.queryByRole("dialog")));
	assert.deepStrictEqual(Object.keys(changed), [links[0]!.id]);
});
