import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, assert, beforeEach, it, vi } from "vitest";
import { routeTree } from "../../../route-tree.gen.ts";

// The signed-in app at an address, over a fake Worker: the session, the list and `GET /links/:id`.

const links = [
	{
		_tag: "Link",
		id: "019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d3e",
		url: "https://www.inkandswitch.com/local-first/",
		title: "Local-first software",
		savedAt: "2026-12-22T10:00:00.000Z"
	},
	{
		_tag: "Link",
		id: "019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d3f",
		url: "https://developers.cloudflare.com/d1/",
		title: "Cloudflare D1 docs",
		savedAt: "2026-12-21T10:00:00.000Z"
	}
];

let requests: Array<string> = [];

beforeEach(() => {
	requests = [];
	// jsdom doesn't scroll.
	Element.prototype.scrollIntoView = () => {};
	// jsdom has no matchMedia: every query fails, so this is a phone-sized window.
	vi.stubGlobal("matchMedia", (query: string) => ({
		matches: false,
		media: query,
		addEventListener: () => {},
		removeEventListener: () => {}
	}));
	vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
		const url = new URL(input instanceof Request ? input.url : String(input), "http://localhost");
		requests.push(url.pathname);
		if (url.pathname === "/api/auth/get-session") {
			return Response.json({ user: { id: "user-1", email: "ada@example.com", name: "Ada" } });
		}
		if (url.pathname === "/api/links") {
			return Response.json({ links, nextCursor: null });
		}
		const id = url.pathname.match(/^\/api\/links\/(.+)$/)?.[1];
		const link = links.find((candidate) => candidate.id === id);
		return link ? Response.json(link) : Response.json({ _tag: "LinkNotFound" }, { status: 404 });
	});
});

afterEach(() => {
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
