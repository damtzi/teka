import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, assert, beforeEach, it, vi } from "vitest";
import { shortcuts } from "#lib/shortcuts.ts";
import { routeTree } from "../../route-tree.gen.ts";

// The Settings page in the signed-in app, at desktop width, over a fake Worker.

const link = {
	_tag: "Link",
	id: "019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d3e",
	url: "https://www.inkandswitch.com/local-first/",
	title: "Local-first software",
	savedAt: "2026-12-22T10:00:00.000Z",
	favoritedAt: null,
	archivedAt: null,
	status: "failed",
	failure: "not_found",
	article: null,
	noteCount: 0,
	folderId: null,
	tagIds: []
};

let user: { id: string; email: string; name: string } | null;
let answer: (path: string, body: Record<string, unknown>) => Response;
let sockets: Array<EventTarget>;

beforeEach(() => {
	user = { id: `user-${Math.random()}`, email: "ada@example.com", name: "Ada Lovelace" };
	answer = () => new Response("Down", { status: 503 });
	sockets = [];
	Element.prototype.scrollIntoView = () => {};
	vi.stubGlobal("matchMedia", (query: string) => ({
		matches: query.includes("min-width"),
		media: query,
		addEventListener: () => {},
		removeEventListener: () => {}
	}));
	vi.stubGlobal(
		"WebSocket",
		class extends EventTarget {
			constructor() {
				super();
				sockets.push(this);
			}
			send() {}
			close() {}
		}
	);
	vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
		const request = new Request(
			input instanceof Request ? input : new URL(String(input), "http://localhost"),
			init
		);
		const { pathname } = new URL(request.url);
		if (pathname === "/api/auth/get-session") return Response.json(user && { user });
		if (request.method === "POST") return answer(pathname, await request.json());
		if (pathname === "/api/links") return Response.json({ links: [link], nextCursor: null });
		if (pathname === `/api/links/${link.id}`) return Response.json(link);
		if (pathname === "/api/links/archived") return Response.json({ links: [], nextCursor: null });
		if (pathname === "/api/notes") return Response.json({ notes: [], nextCursor: null });
		return Response.json([]);
	});
});

afterEach(() => {
	cleanup();
	localStorage.clear();
	vi.unstubAllGlobals();
});

const open = async (address = "/settings") => {
	const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	const router = createRouter({
		routeTree,
		context: { queryClient },
		history: createMemoryHistory({ initialEntries: [address] })
	});
	render(
		<QueryClientProvider client={queryClient}>
			<RouterProvider router={router} />
		</QueryClientProvider>
	);
	await act(() => router.load());
	return router;
};
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const type = (label: string, value: string) =>
	fireEvent.change(screen.getByLabelText(label), { target: { value } });

it("saves the name and shows it in the sidebar", async () => {
	answer = (path, body) => {
		assert.strictEqual(path, "/api/auth/update-user");
		user = { ...user!, name: String(body["name"]) };
		return Response.json({ status: true });
	};
	await open();
	const save = screen.getByRole("button", { name: "Save" }) as HTMLButtonElement;
	assert.isTrue(save.disabled);
	type("Name", "   ");
	screen.getByText("Enter a name.");
	assert.isTrue(save.disabled);
	type("Name", " Ada  King ");
	fireEvent.click(save);
	await screen.findByText("Ada King");
	assert.strictEqual((screen.getByLabelText("Name") as HTMLInputElement).value, "Ada King");
});

it("keeps the typed name when saving fails", async () => {
	await open();
	type("Name", "Ada King");
	press("Save");
	await screen.findByText("Couldn’t save your name. Try again.");
	assert.strictEqual((screen.getByLabelText("Name") as HTMLInputElement).value, "Ada King");
});

it("lists every shortcut", async () => {
	await open();
	for (const { label } of Object.values(shortcuts)) screen.getAllByText(label);
});

it("opens the original site with the reader switch off, and offers the reader", async () => {
	const router = await open();
	fireEvent.click(screen.getByRole("switch", { name: "Open links in the reader" }));
	await act(() => router.navigate({ to: "/" }));
	const row = await screen.findByRole("link", { name: /^inkandswitch/ });
	assert.strictEqual(row.getAttribute("href"), link.url);
	assert.strictEqual(row.getAttribute("target"), "_blank");
	const reader = screen.getByLabelText("Open “Local-first software” in the reader");
	assert.strictEqual(reader.getAttribute("href"), `/links/${link.id}`);
});

it("opens a link without the details panel with that switch off", async () => {
	const router = await open();
	fireEvent.click(screen.getByRole("switch", { name: "Show the details panel" }));
	await act(() => router.navigate({ to: "/links/$linkId", params: { linkId: link.id as never } }));
	press("Show notes and details");
	screen.getByRole("complementary", { name: "Notes and details" });
});

it("ignores what isn't a preference in the browser's storage", async () => {
	localStorage.setItem(`teka:reading:${user!.id}`, '{"openInReader":"no"}');
	await open();
	const reader = screen.getByRole("switch", { name: "Open links in the reader" });
	assert.strictEqual(reader.getAttribute("aria-checked"), "true");
});

it("asks for the password, then deletes and shows the sign-in page", async () => {
	const { id } = user!;
	const router = await open();
	fireEvent.click(screen.getByRole("switch", { name: "Show the details panel" }));
	assert.isNotNull(localStorage.getItem(`teka:reading:${id}`));
	press("Delete account");
	const dialog = await screen.findByRole("alertdialog");
	const confirm = [...dialog.querySelectorAll("button")].at(-1)!;
	assert.isTrue(confirm.disabled);

	answer = () => Response.json({ message: "No", code: "INVALID_PASSWORD" }, { status: 400 });
	type("Password", "wrong one");
	fireEvent.click(confirm);
	await screen.findByText("Wrong password.");

	answer = () => Response.json({ message: "No" }, { status: 429 });
	type("Password", "another one");
	fireEvent.click(confirm);
	await screen.findByText("Too many tries. Wait a minute and try again.");

	answer = (path, body) => {
		assert.strictEqual(path, "/api/auth/delete-user");
		assert.deepStrictEqual(body, { password: "correct horse" });
		user = null;
		return Response.json({ success: true });
	};
	type("Password", "correct horse");
	fireEvent.click(confirm);
	await screen.findByText("Your account was deleted");
	assert.strictEqual(router.state.location.pathname, "/sign-in");
	assert.isNull(localStorage.getItem(`teka:reading:${id}`));
});

it("leaves when the account was deleted in another tab", async () => {
	await open();
	user = null;
	act(() => {
		sockets[0]!.dispatchEvent(
			new MessageEvent("message", { data: JSON.stringify({ _tag: "AccountDeleted" }) })
		);
	});
	await waitFor(() => screen.getByText("Your account was deleted"));
});
