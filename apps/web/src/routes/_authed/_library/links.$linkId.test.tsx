import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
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
		noteCount: 0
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
		noteCount: 0
	}
];

// The stored article, with what DOMPurify must remove if the server ever let it through.
const content = {
	kind: "article",
	html: '<p>Cloud apps are popular.</p><img src="https://x.example/a.png" onerror="window.hacked = 1"><a href="javascript:alert(1)">bad</a>'
};

let requests: Array<string> = [];
// What the user changed on a link (PATCH), kept by the fake Worker. `down` makes a change fail.
let changed: Record<string, { favoritedAt?: string | null; archivedAt?: string | null }> = {};
let down = false;
const date = (on: boolean) => (on ? "2026-12-24T10:00:00.000Z" : null);
const stored = () => links.map((link) => ({ ...link, ...changed[link.id] }));

beforeEach(() => {
	requests = [];
	changed = {};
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
