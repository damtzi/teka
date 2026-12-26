import type { FetchFailure, Link } from "@teka/domain";
import { DateTime } from "effect";
import { dateIn } from "#features/links/api/place-link.ts";
import type { LinkListView } from "#features/links/api/list-links.ts";
import { shortSavedAt } from "#lib/dates.ts";

// How a link reads in the list and the reader.

// "www.inkandswitch.com" → "inkandswitch.com".
export const siteOf = (link: Pick<Link, "url">) => link.url.hostname.replace(/^www\./, "");

// The address without the scheme: "inkandswitch.com/local-first/".
export const addressOf = (link: Pick<Link, "url">) => {
	const path = link.url.pathname === "/" ? "" : link.url.pathname;
	return `${siteOf(link)}${path}${link.url.search}`;
};

// The title the user gave, else the article's, else the address.
export const titleOf = (link: Link) => link.title ?? link.article?.title ?? addressOf(link);

export const savedDateOf = (link: Link) => DateTime.toDate(link.savedAt);

// The date a list sorts and groups a link by: saved, favorited or archived.
export const dateOf = (view: LinkListView, link: Link) =>
	DateTime.toDate(dateIn(view, link) ?? link.savedAt);

// "Today at 13:02" → "today at 13:02", after a verb. Month names keep their capital.
export const lowerFirst = (text: string) =>
	/^(Today|Yesterday|Just now)/.test(text) ? text[0]!.toLowerCase() + text.slice(1) : text;

// The row's date: "2h ago" on Home and in folders and tags, "Favorited 2h ago" and "Archived Dec 15" in the other lists.
export const rowDateOf = (view: LinkListView, link: Link, now: Date) => {
	const date = shortSavedAt(dateOf(view, link), now);
	if (view === "favorites") return `Favorited ${lowerFirst(date)}`;
	return view === "archived" ? `Archived ${lowerFirst(date)}` : date;
};

// "32 min"; the reader adds "read".
export const readingTimeOf = (link: Link) =>
	link.article === null ? null : `${link.article.readingMinutes} min`;

// The row's one-line status, for links that are not ready.
export const statusLineOf = (link: Link): string | null => {
	switch (link.status) {
		case "ready":
			return null;
		case "pending":
			return "Fetching article…";
		case "too_large":
			return "Too long for reader view";
		case "blocked":
			return link.failure === "not_html" ? "Not a web page" : "The site blocked fetching";
		case "failed":
			if (link.failure === "not_fetched") return "Not fetched yet";
			return link.failure === "too_heavy" ? "Too heavy to fetch" : "Couldn’t fetch the article";
	}
};

// The reader's notice for a link with no article: a title and one sentence.
export const failureTextOf = (
	link: Link
): { readonly title: string; readonly description: string } => {
	const site = siteOf(link);
	const reasons: Record<FetchFailure, { title: string; description: string }> = {
		not_fetched: {
			title: "Not fetched yet",
			description: "This link was saved before Teka fetched articles."
		},
		unreachable: {
			title: "Couldn’t fetch the article",
			description: `${site} didn’t answer, even after a few tries.`
		},
		too_heavy: {
			title: "Too heavy to fetch",
			description:
				"This page takes more work to read than Teka is allowed right now. Trying again sometimes works."
		},
		not_found: {
			title: "Couldn’t fetch the article",
			description: `${site} says this page doesn’t exist (404).`
		},
		refused: {
			title: `${site} blocked fetching`,
			description: "The site refused Teka’s request. Some sites only open in a browser."
		},
		not_html: {
			title: "Not a web page",
			description: "This link is a file, such as a PDF, that the reader can’t show yet."
		},
		no_article: {
			title: "No article found",
			description: "The page has no readable text, such as a paywall or an app."
		}
	};
	return reasons[link.failure ?? "unreachable"];
};
