import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, assert, beforeEach, it, vi } from "vitest";
import { routeTree } from "../../../route-tree.gen.ts";

// Folders and tags in the signed-in app, at desktop width, over a fake Worker that keeps them.

const uuid = (n: number) => `019aef3c-7a10-7c3e-9d2b-4f6a8b1c2${n}`;
const [work, design, css] = [uuid(100), uuid(101), uuid(200)];

interface StoredLink {
	id: string;
	title: string;
	folderId: string | null;
	tagIds: Array<string>;
	archivedAt: string | null;
}
interface StoredGroup {
	id: string;
	name: string;
}
let links: Array<StoredLink> = [];
let folders: Array<StoredGroup> = [];
let tags: Array<StoredGroup> = [];
let requests: Array<string> = [];
let down = false;

const linkOf = (link: StoredLink) => ({
	_tag: "Link",
	url: `https://example.com/${link.title}`,
	savedAt: `2026-12-2${link.id.at(-1)}T10:00:00.000Z`,
	favoritedAt: null,
	status: "failed",
	failure: "not_fetched",
	article: null,
	noteCount: 0,
	...link
});
const json = (body: unknown, status = 200) => Response.json(body, { status });
const page = (listed: ReadonlyArray<StoredLink>) =>
	json({
		links: listed.toSorted((a, b) => b.id.localeCompare(a.id)).map(linkOf),
		nextCursor: null
	});

const groupsApi = (
	kind: "Folder" | "Tag",
	method: string,
	id: string | undefined,
	listsLinks: boolean,
	name: string
) => {
	const groups = kind === "Folder" ? folders : tags;
	const has = (link: StoredLink, group: string | undefined) =>
		kind === "Folder" ? link.folderId === group : link.tagIds.includes(group!);
	const groupOf = (group: StoredGroup) => ({
		_tag: kind,
		...group,
		linkCount: links.filter((link) => has(link, group.id)).length
	});
	const taken = groups.some(
		(group) => group.id !== id && group.name.toLowerCase() === name.toLowerCase()
	);
	if (method === "POST" || method === "PATCH") {
		if (taken) return json({ _tag: `${kind}NameTaken` }, 409);
		const group = groups.find((other) => other.id === id) ?? { id: uuid(300), name };
		group.name = name;
		if (method === "POST") groups.push(group);
		return json(groupOf(group), method === "POST" ? 201 : 200);
	}
	if (method === "DELETE") {
		if (kind === "Folder") folders = folders.filter((group) => group.id !== id);
		else tags = tags.filter((group) => group.id !== id);
		for (const link of links) {
			if (link.folderId === id) link.folderId = null;
			link.tagIds = link.tagIds.filter((tag) => tag !== id);
		}
		return new Response(null, { status: 204 });
	}
	if (!listsLinks) return json(groups.map(groupOf));
	if (!groups.some((group) => group.id === id)) return json({ _tag: `${kind}NotFound` }, 404);
	return page(links.filter((link) => has(link, id)));
};

beforeEach(() => {
	requests = [];
	down = false;
	folders = [
		{ id: work, name: "Work" },
		{ id: design, name: "Design" }
	];
	tags = [{ id: css, name: "css" }];
	links = [
		{ id: uuid(901), title: "First", folderId: work, tagIds: [css], archivedAt: null },
		{ id: uuid(902), title: "Second", folderId: work, tagIds: [], archivedAt: null },
		{
			id: uuid(903),
			title: "Third",
			folderId: work,
			tagIds: [],
			archivedAt: "2026-12-24T10:00:00.000Z"
		}
	];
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
	vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
		const request = new Request(
			new URL(input instanceof Request ? input.url : String(input), "http://localhost"),
			input instanceof Request ? input : init
		);
		const { pathname } = new URL(request.url);
		const { method } = request;
		requests.push(`${method} ${pathname}`);
		if (pathname === "/api/auth/get-session") {
			return json({ user: { id: "user-1", email: "ada@example.com", name: "Ada" } });
		}
		if (down) return new Response("Down", { status: 503 });
		const body = method === "POST" || method === "PATCH" ? await request.json() : {};
		const [, , root, id, part, tagId] = pathname.split("/");
		if (root === "folders" || root === "tags") {
			const kind = root === "folders" ? "Folder" : "Tag";
			return groupsApi(kind, method, id, part === "links", body.name ?? "");
		}
		if (root === "notes") return json({ notes: [], nextCursor: null });
		if (id === undefined && method === "POST") {
			const saved = {
				id: uuid(909),
				title: "Saved",
				folderId: body.folderId ?? null,
				tagIds: [],
				archivedAt: null
			};
			links.push(saved);
			return json(linkOf(saved), 201);
		}
		if (id === undefined) return page(links.filter((link) => link.archivedAt === null));
		const link = links.find((other) => other.id === id);
		if (!link) return json({ _tag: "LinkNotFound" }, 404);
		if (part === "tags" && method === "POST") {
			let tag = tags.find((other) => other.name === body.name);
			if (!tag) tags.push((tag = { id: uuid(400), name: body.name }));
			if (!link.tagIds.includes(tag.id)) link.tagIds.push(tag.id);
		} else if (part === "tags") {
			link.tagIds = link.tagIds.filter((other) => other !== tagId);
		} else if (method === "PATCH" && "folderId" in body) {
			link.folderId = body.folderId;
		}
		return json(linkOf(link));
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
	await screen.findByRole("group", { name: "Folders" });
	return router;
};
const group = (name: string) => screen.getByRole("group", { name });
/** The sidebar's rows: "Work 3". */
const rows = (name: string) =>
	within(group(name))
		.queryAllByRole("listitem")
		.map((item) => item.textContent?.replace(/\s*links?$/, "").replace(/(\d+)$/, " $1"));
const enter = async (field: HTMLElement, value: string) => {
	await act(async () => void fireEvent.change(field, { target: { value } }));
	await act(async () => void fireEvent.keyDown(field, { key: "Enter" }));
};
const click = (element: HTMLElement) => act(async () => void fireEvent.click(element));
const row = (name: string) => screen.queryByRole("link", { name: new RegExp(name) });

it("lists folders and tags by name with their counts, archived links included", async () => {
	await open("/");
	await vi.waitFor(() => assert.deepStrictEqual(rows("Folders"), ["Design 0", "Work 3"]));
	assert.deepStrictEqual(rows("Tags"), ["css 1"]);
	// Home hides what the folder counts.
	assert.isNull(row("Third"));
});

it("opens a folder with its archived links marked, and keeps it beside an open link", async () => {
	const router = await open(`/folders/${work}`);
	await screen.findByRole("heading", { name: "Work" });
	await vi.waitFor(() => assert.isNotNull(row("Third")));
	assert.include(row("Third")!.textContent, "Archived");
	assert.notInclude(row("First")!.textContent, "Archived");
	await click(row("Second")!);
	assert.deepStrictEqual(router.state.location.search, { in: `folder-${work}` });
	await act(async () => void fireEvent.keyDown(window, { key: "j" }));
	await vi.waitFor(() => assert.strictEqual(router.state.location.pathname, `/links/${uuid(901)}`));
	await act(async () => void fireEvent.keyDown(window, { key: "Escape" }));
	await vi.waitFor(() => assert.strictEqual(router.state.location.pathname, `/folders/${work}`));
});

it("creates a folder and opens it, and says when the name is taken", async () => {
	const router = await open("/");
	await click(screen.getByRole("button", { name: "New folder" }));
	const field = screen.getByLabelText("New folder", { selector: "input" });
	await enter(field, "work");
	await screen.findByText("You already have a folder called “work”.");
	await enter(field, "  Papers ");
	await screen.findByRole("heading", { name: "Papers" });
	await screen.findByText("This folder is empty");
	assert.strictEqual(router.state.location.pathname, `/folders/${uuid(300)}`);
	assert.isNull(screen.queryByLabelText("New folder", { selector: "input" }));
});

it("cancels a new name with Esc, and saves a tag in lowercase by clicking away", async () => {
	await open("/");
	await click(screen.getByRole("button", { name: "New tag" }));
	const first = screen.getByLabelText("New tag", { selector: "input" });
	fireEvent.change(first, { target: { value: "never" } });
	await act(async () => void fireEvent.keyDown(first, { key: "Escape" }));
	await click(screen.getByRole("button", { name: "New tag" }));
	const field = screen.getByLabelText("New tag", { selector: "input" });
	fireEvent.change(field, { target: { value: "#Über" } });
	await act(async () => void fireEvent.blur(field));
	await screen.findByRole("heading", { name: "über" });
	assert.deepStrictEqual(
		tags.map((tag) => tag.name),
		["css", "über"]
	);
});

const menu = async (name: string, item: string) => {
	await click(await screen.findByRole("button", { name: `More for “${name}”` }));
	await click(await screen.findByRole("menuitem", { name: item }));
};

it("renames a folder in its header", async () => {
	await open(`/folders/${work}`);
	await menu("Work", "Rename");
	await enter(await screen.findByLabelText("Rename folder"), "Office");
	await screen.findByRole("heading", { name: "Office" });
	await vi.waitFor(() => assert.deepStrictEqual(rows("Folders"), ["Design 0", "Office 3"]));
});

it("asks before deleting a folder, keeps the question when it fails, and keeps the links", async () => {
	const router = await open(`/folders/${work}`);
	await vi.waitFor(() => assert.isNotNull(row("First")));
	await menu("Work", "Delete folder");
	const dialog = await screen.findByRole("alertdialog", { name: "Delete “Work”?" });
	assert.include(dialog.textContent, "Its 3 links stay in your library, without a folder.");
	down = true;
	await click(within(dialog).getByRole("button", { name: "Delete folder" }));
	await screen.findByText("Couldn’t delete the folder. Try again.");
	down = false;
	await click(within(dialog).getByRole("button", { name: "Delete folder" }));
	await vi.waitFor(() => assert.strictEqual(router.state.location.pathname, "/"));
	await vi.waitFor(() => assert.deepStrictEqual(rows("Folders"), ["Design 0"]));
	await vi.waitFor(() => assert.isNotNull(row("First")));
});

it("says when a folder doesn’t exist, without asking for a malformed one", async () => {
	await open(`/folders/${uuid(999)}`);
	await screen.findByText("Folder not found");
	cleanup();
	await open("/tags/nonsense");
	await screen.findByText("Tag not found");
	assert.isFalse(requests.some((request) => request.includes("nonsense")));
});

it("keeps a link open, with Home beside it, when its folder is gone", async () => {
	const router = await open(`/links/${uuid(901)}?in=folder-${uuid(999)}`);
	await vi.waitFor(() => assert.deepStrictEqual(router.state.location.search, {}));
	assert.strictEqual(router.state.location.pathname, `/links/${uuid(901)}`);
	await screen.findByRole("heading", { name: "Home" });
});

it("moves a link out of the folder on screen, keeps it open, and undoes it", async () => {
	const router = await open(`/links/${uuid(901)}?in=folder-${work}`);
	await click(await screen.findByRole("button", { name: "Folder: Work" }));
	await click(await screen.findByRole("option", { name: "Design" }));
	await screen.findByRole("button", { name: "Folder: Design" });
	await vi.waitFor(() => assert.isNull(row("First")));
	assert.strictEqual(router.state.location.pathname, `/links/${uuid(901)}`);
	await vi.waitFor(() => assert.deepStrictEqual(rows("Folders"), ["Design 1", "Work 2"]));
	await click(await screen.findByRole("button", { name: "Undo" }));
	await vi.waitFor(() => assert.isNotNull(row("First")));
	await vi.waitFor(() => assert.strictEqual(links[0]!.folderId, work));
});

it("puts the folder back when moving fails", async () => {
	await open(`/links/${uuid(901)}`);
	await click(await screen.findByRole("button", { name: "Folder: Work" }));
	down = true;
	await click(await screen.findByRole("option", { name: "No folder" }));
	await screen.findByText("Couldn’t move it out of the folder. Try again.");
	await screen.findByRole("button", { name: "Folder: Work" });
});

it("creates a folder from the picker and moves the link there", async () => {
	await open(`/links/${uuid(901)}`);
	await click(await screen.findByRole("button", { name: "Folder: Work" }));
	fireEvent.change(await screen.findByPlaceholderText("Find or create a folder…"), {
		target: { value: "Papers" }
	});
	await click(await screen.findByRole("option", { name: "Create “Papers”" }));
	await screen.findByRole("button", { name: "Folder: Papers" });
	await vi.waitFor(() => assert.strictEqual(links[0]!.folderId, uuid(300)));
});

const details = () => within(screen.getByRole("complementary", { name: "Notes and details" }));

it("adds a new tag in lowercase, takes it off again, and finds one typed in another case", async () => {
	await open(`/links/${uuid(902)}`);
	await click(await screen.findByRole("button", { name: "Add tags" }));
	const find = await screen.findByPlaceholderText("Find or create a tag…");
	fireEvent.change(find, { target: { value: "CSS" } });
	await screen.findByRole("option", { name: "css" });
	assert.isNull(screen.queryByRole("option", { name: /Create/ }));

	fireEvent.change(find, { target: { value: "Sync" } });
	await click(await screen.findByRole("option", { name: "Create “sync”" }));
	await vi.waitFor(() => assert.isNotNull(details().queryByText("sync")));
	await vi.waitFor(() => assert.deepStrictEqual(links[1]!.tagIds, [uuid(400)]));
	await vi.waitFor(() => assert.deepStrictEqual(rows("Tags"), ["css 1", "sync 1"]));

	await click(await screen.findByRole("option", { name: /sync/ }));
	await vi.waitFor(() => assert.isNull(details().queryByText("sync")));
	await vi.waitFor(() => assert.deepStrictEqual(links[1]!.tagIds, []));
	await vi.waitFor(() => assert.deepStrictEqual(rows("Tags"), ["css 1", "sync 0"]));
});

it("removes a new tag again when it couldn’t be saved", async () => {
	await open(`/links/${uuid(902)}`);
	await click(await screen.findByRole("button", { name: "Add tags" }));
	fireEvent.change(await screen.findByPlaceholderText("Find or create a tag…"), {
		target: { value: "sync" }
	});
	down = true;
	await click(await screen.findByRole("option", { name: "Create “sync”" }));
	await screen.findByText("Couldn’t add “sync”. Try again.");
	assert.isNull(details().queryByText("sync"));
	assert.deepStrictEqual(rows("Tags"), ["css 1"]);
});

it("saves a new link in the folder on screen", async () => {
	await open(`/folders/${work}`);
	await vi.waitFor(() => assert.isNotNull(row("First")));
	await click(screen.getByRole("button", { name: "Save link" }));
	const url = (await screen.findByLabelText("Link")) as HTMLInputElement;
	await screen.findByRole("button", { name: "Folder: Work" });
	fireEvent.change(url, { target: { value: "https://example.com/new" } });
	await act(async () => void fireEvent.submit(url.form!));
	await vi.waitFor(() => assert.isNotNull(row("Saved")));
	assert.strictEqual(links.at(-1)!.folderId, work);
	await vi.waitFor(() => assert.deepStrictEqual(rows("Folders"), ["Design 0", "Work 4"]));
});
