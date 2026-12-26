import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { NoteId } from "@teka/domain";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, assert, beforeEach, it, vi } from "vitest";
import { routeTree } from "../../../route-tree.gen.ts";

// The search menu in the signed-in app, at desktop width, over a fake Worker.

const uuid = (n: number) => `019aef3c-7a10-7c3e-9d2b-4f6a8b1c2${n}`;
const [effectFolder, plain, archived, note] = [uuid(100), uuid(201), uuid(202), uuid(301)];

let searches: Array<string> = [];
let down = false;
let results: { links: Array<unknown>; notes: Array<unknown> } = { links: [], notes: [] };

const link = (id: string, title: string, more: object = {}) => ({
	id,
	url: "https://example.com/a",
	title: [{ text: title, match: true }],
	address: [{ text: "example.com/a", match: false }],
	site: null,
	author: null,
	excerpt: null,
	archived: false,
	...more
});

beforeEach(() => {
	searches = [];
	down = false;
	results = {
		links: [link(plain, "Effect <b>UI</b>"), link(archived, "Old effect", { archived: true })],
		notes: [
			{
				id: note,
				link: { id: plain, url: "https://example.com/a", title: "Effect UI" },
				text: [{ text: "About effects", match: true }]
			}
		]
	};
	// jsdom doesn't scroll or measure.
	Element.prototype.scrollIntoView = () => {};
	vi.stubGlobal(
		"ResizeObserver",
		class {
			observe() {}
			unobserve() {}
			disconnect() {}
		}
	);
	// Every min-width matches: a desktop.
	vi.stubGlobal("matchMedia", (query: string) => ({
		matches: query.includes("min-width"),
		media: query,
		addEventListener: () => {},
		removeEventListener: () => {}
	}));
	vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
		const url = new URL(input instanceof Request ? input.url : String(input), "http://localhost");
		if (url.pathname === "/api/auth/get-session") {
			return Response.json({ user: { id: "user-1", email: "ada@example.com", name: "Ada" } });
		}
		if (url.pathname === "/api/search") {
			searches.push(url.searchParams.get("q")!);
			return down ? new Response("Down", { status: 503 }) : Response.json(results);
		}
		if (url.pathname === "/api/folders") {
			return Response.json([{ _tag: "Folder", id: effectFolder, name: "Effect", linkCount: 9 }]);
		}
		if (url.pathname === "/api/tags") return Response.json([]);
		if (url.pathname === "/api/notes") return Response.json({ notes: [], nextCursor: null });
		if (/^\/api\/(links|links\/archived|folders\/.+\/links)$/.test(url.pathname)) {
			return Response.json({ links: [], nextCursor: null });
		}
		return Response.json({ _tag: "LinkNotFound" }, { status: 404 });
	});
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

/** The app on Home, with the menu opened by `/`. */
const open = async () => {
	const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	const router = createRouter({
		routeTree,
		context: { queryClient },
		history: createMemoryHistory({ initialEntries: ["/"] })
	});
	render(
		<QueryClientProvider client={queryClient}>
			<RouterProvider router={router} />
		</QueryClientProvider>
	);
	await screen.findByText("Effect");
	await act(async () => void fireEvent.keyDown(document.body, { key: "/" }));
	return { router, field: await screen.findByPlaceholderText("Search your library…") };
};
const type = (field: HTMLElement, value: string) =>
	act(async () => void fireEvent.change(field, { target: { value } }));
const press = (field: HTMLElement, key: string) =>
	act(async () => void fireEvent.keyDown(field, { key }));
const options = () => screen.queryAllByRole("option").map((option) => option.textContent);
const selected = () => screen.getByRole("option", { selected: true }).textContent;

it("finds folders at once, and links and notes after a pause, with one request", async () => {
	const { field } = await open();
	screen.getByText("Search links, notes, folders and tags.");
	await type(field, "ef");
	assert.deepStrictEqual(options(), ["Folder: Effect9 links"]);
	screen.getByText("Type 3 characters to search links and notes.");
	for (const text of ["eff", "effe", "effect"]) await type(field, text);
	screen.getByText("Searching…");
	await screen.findByRole("option", { name: /Old effect/ });
	assert.deepStrictEqual(options(), [
		"Folder: Effect9 links",
		// The title is text, never markup.
		"Effect <b>UI</b>example.com",
		"Old effectexample.comArchived",
		"About effectsEffect UI"
	]);
	assert.deepStrictEqual(searches, ["effect"]);
	// Too short again: the results don't stay.
	await type(field, "ef");
	assert.lengthOf(options(), 1);
});

it("opens what the arrows choose, each beside a list that has it", async () => {
	const { router, field } = await open();
	await type(field, "effect");
	await screen.findByRole("option", { name: /Old effect/ });
	assert.include(selected(), "Folder");
	await press(field, "ArrowDown");
	await press(field, "ArrowDown");
	assert.include(selected(), "Old effect");
	await press(field, "Enter");
	await waitFor(() => assert.strictEqual(router.state.location.pathname, `/links/${archived}`));
	assert.deepStrictEqual(router.state.location.search, { in: "archived" });
	await waitFor(() => assert.isNull(screen.queryByPlaceholderText("Search your library…")));
});

it("opens a note on its link, and a folder's page", async () => {
	const { router, field } = await open();
	await type(field, "effect");
	const found = await screen.findByRole("option", { name: /About/ });
	await act(async () => void fireEvent.click(found));
	await waitFor(() => assert.strictEqual(router.state.location.pathname, `/links/${plain}`));
	assert.deepStrictEqual(router.state.location.search, { note: NoteId.make(note) });

	await act(async () => void fireEvent.keyDown(document.body, { key: "/" }));
	const again = await screen.findByPlaceholderText<HTMLInputElement>("Search your library…");
	assert.strictEqual(again.value, "");
	await type(again, "eff");
	await press(again, "Enter");
	await waitFor(() =>
		assert.strictEqual(router.state.location.pathname, `/folders/${effectFolder}`)
	);
});

it("says when nothing matches", async () => {
	results = { links: [], notes: [] };
	const { field } = await open();
	await type(field, "quantum");
	await screen.findByText("Nothing matches “quantum”.");
	await type(field, "effect");
	await screen.findByText("No links or notes match.");
});

it("keeps folders when the search fails, and tries again", async () => {
	down = true;
	const { field } = await open();
	await type(field, "effect");
	await screen.findByText(/Couldn’t search/);
	assert.lengthOf(options(), 1);
	down = false;
	await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Try again" })));
	await screen.findByRole("option", { name: /Old effect/ });
});
