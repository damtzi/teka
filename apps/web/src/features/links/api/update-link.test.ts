import { QueryClient, type InfiniteData } from "@tanstack/react-query";
import { Link, type LinkChanges, LinkId, type LinksPage, type LinkView } from "@teka/domain";
import { DateTime } from "effect";
import { afterEach, assert, beforeEach, describe, it, vi } from "vitest";
import { getLinkKey } from "./get-link.ts";
import { listLinksQuery } from "./list-links.ts";
import { applyLiveMessage } from "./live-updates.ts";
import { placeLink } from "./place-link.ts";
import { updateLinkMutation } from "./update-link.ts";

const user = "alice";
const at = (time: string) => DateTime.makeUnsafe(`2026-12-${time}:00.000Z`);

// Links saved on Dec 1, 2, 3 …: `n` also ends the id.
const link = (n: number, dates: Partial<Pick<Link, "favoritedAt" | "archivedAt">> = {}) =>
	new Link({
		id: LinkId.make(`019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d0${n}`),
		url: new URL(`https://example.com/${n}`),
		title: `Link ${n}`,
		savedAt: at(`0${n}T10:00`),
		favoritedAt: null,
		archivedAt: null,
		status: "pending",
		failure: null,
		article: null,
		noteCount: 0,
		folderId: null,
		tagIds: [],
		...dates
	});

const pages = (...all: ReadonlyArray<ReadonlyArray<Link>>): InfiniteData<LinksPage> => ({
	pages: all.map((links, i) => ({ links, nextCursor: i < all.length - 1 ? `c${i}` : null })),
	pageParams: all.map((_, i) => (i === 0 ? null : `c${i - 1}`))
});
const titles = (data: InfiniteData<LinksPage> | undefined) =>
	data?.pages.map((page) => page.links.map((item) => item.title));

describe("placeLink", () => {
	const list = pages([link(5), link(3)], [link(2)]);

	it("removes a link that no longer belongs", () => {
		const result = placeLink(list, "home", link(3, { archivedAt: at("20T10:00") }));
		assert.deepStrictEqual(titles(result), [["Link 5"], ["Link 2"]]);
	});

	it("puts a link back in the list's order, across pages", () => {
		assert.deepStrictEqual(titles(placeLink(list, "home", link(4))), [
			["Link 5", "Link 4", "Link 3"],
			["Link 2"]
		]);
		assert.deepStrictEqual(titles(placeLink(list, "home", link(1))), [
			["Link 5", "Link 3"],
			["Link 2", "Link 1"]
		]);
	});

	it("leaves out a link that belongs to a page not loaded yet", () => {
		const partial = { ...list, pages: list.pages.map((page) => ({ ...page, nextCursor: "more" })) };
		assert.deepStrictEqual(titles(placeLink(partial, "home", link(1))), titles(list));
	});

	it("sorts Favorites by when they were favorited, not saved", () => {
		const favorites = pages([link(5, { favoritedAt: at("10T10:00") })]);
		const result = placeLink(favorites, "favorites", link(1, { favoritedAt: at("11T10:00") }));
		assert.deepStrictEqual(titles(result), [["Link 1", "Link 5"]]);
	});

	it("fills an empty list", () => {
		assert.deepStrictEqual(titles(placeLink(pages([]), "home", link(1))), [["Link 1"]]);
	});
});

const down = () => new Response("Down", { status: 503 });
const saved = (value: Link) =>
	Response.json({
		...value,
		_tag: "Link",
		url: value.url.href,
		savedAt: DateTime.formatIso(value.savedAt),
		favoritedAt: value.favoritedAt && DateTime.formatIso(value.favoritedAt),
		archivedAt: value.archivedAt && DateTime.formatIso(value.archivedAt)
	});

describe("updateLinkMutation", () => {
	// The Worker: each PATCH waits until the test answers it.
	let patches: Array<{ body: unknown; answer: (response: Response) => void }>;
	let client: QueryClient;
	const shown = (view: LinkView) =>
		titles(client.getQueryData(listLinksQuery(user, view).queryKey));
	const update = (target: Link, changes: LinkChanges) =>
		client
			.getMutationCache()
			.build(client, updateLinkMutation(client, user))
			.execute({ link: target, changes })
			.catch(() => undefined);
	const sent = (count: number) => vi.waitFor(() => assert.strictEqual(patches.length, count));
	beforeEach(() => {
		patches = [];
		client = new QueryClient();
		client.setQueryData(listLinksQuery(user, "home").queryKey, pages([link(3), link(2), link(1)]));
		client.setQueryData(listLinksQuery(user, "archived").queryKey, pages([]));
		vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
			const request = new Request(input, init);
			const body: unknown = await request.json();
			return new Promise<Response>((answer) => patches.push({ body, answer }));
		});
	});
	afterEach(() => vi.unstubAllGlobals());

	it("shows the change at once, then the server's date", async () => {
		const done = update(link(2), { archived: true });
		await sent(1);
		assert.deepStrictEqual(patches[0]!.body, { archived: true });
		assert.deepStrictEqual(shown("home"), [["Link 3", "Link 1"]]);
		assert.deepStrictEqual(shown("archived"), [["Link 2"]]);

		patches[0]!.answer(saved(link(2, { archivedAt: at("24T09:00") })));
		await done;
		const archived = client.getQueryData(listLinksQuery(user, "archived").queryKey);
		assert.deepStrictEqual(archived?.pages[0]?.links[0]?.archivedAt, at("24T09:00"));
	});

	it("puts both links back when two quick changes fail", async () => {
		const done = [update(link(3), { archived: true }), update(link(2), { archived: true })];
		await sent(1);
		assert.deepStrictEqual(shown("home"), [["Link 1"]]);
		patches[0]!.answer(down());
		await sent(2);
		patches[1]!.answer(down());
		await Promise.all(done);
		assert.deepStrictEqual(shown("home"), [["Link 3", "Link 2", "Link 1"]]);
		assert.deepStrictEqual(shown("archived"), [[]]);
	});

	it("sends quick changes to one link in order, and keeps what the server saved", async () => {
		const archive = update(link(2), { archived: true });
		const undo = update(link(2), { archived: false });
		await sent(1);
		assert.deepStrictEqual(shown("home"), [["Link 3", "Link 2", "Link 1"]]);
		patches[0]!.answer(saved(link(2, { archivedAt: at("24T09:00") })));
		await sent(2);
		assert.deepStrictEqual(patches[1]!.body, { archived: false });
		// Undo fails: the link is archived, as the server last said.
		patches[1]!.answer(down());
		await Promise.all([archive, undo]);
		assert.deepStrictEqual(shown("home"), [["Link 3", "Link 1"]]);
		assert.deepStrictEqual(shown("archived"), [["Link 2"]]);
	});

	it("starts from the freshest copy, not an old one of a link that was open", async () => {
		client.setQueryData(getLinkKey(user, link(2).id), link(2), { updatedAt: 1 });
		const favorite = link(2, { favoritedAt: at("20T10:00") });
		client.setQueryData(listLinksQuery(user, "home").queryKey, pages([link(3), favorite]));
		const done = update(favorite, { archived: true });
		await sent(1);
		patches[0]!.answer(down());
		await done;
		const home = client.getQueryData(listLinksQuery(user, "home").queryKey);
		assert.deepStrictEqual(home?.pages[0]?.links[1]?.favoritedAt, at("20T10:00"));
	});

	it("doesn't put back a link that was deleted meanwhile", async () => {
		const done = update(link(2), { archived: true });
		await sent(1);
		patches[0]!.answer(Response.json({ _tag: "LinkNotFound" }, { status: 404 }));
		await done;
		assert.deepStrictEqual(shown("home"), [["Link 3", "Link 1"]]);
	});

	it("ignores pushes until its changes are done, then refetches the lists", async () => {
		const stale = () => client.getQueryState(listLinksQuery(user, "home").queryKey)?.isInvalidated;
		const done = update(link(2), { archived: true });
		await sent(1);
		const push = JSON.stringify({ _tag: "LinkChanged", id: link(2).id, status: "pending" });
		await applyLiveMessage(client, user, push);
		assert.isFalse(stale());
		patches[0]!.answer(saved(link(2, { archivedAt: at("24T09:00") })));
		await done;
		assert.isTrue(stale());
	});
});
