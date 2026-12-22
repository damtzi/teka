import type { FetchFailure, Link } from "@teka/domain";
import { DateTime } from "effect";

// How a link reads in the list and the reader.

// "www.inkandswitch.com" → "inkandswitch.com".
export const siteOf = (link: Link) => link.url.hostname.replace(/^www\./, "");

// The address without the scheme: "inkandswitch.com/local-first/".
export const addressOf = (link: Link) => {
	const path = link.url.pathname === "/" ? "" : link.url.pathname;
	return `${siteOf(link)}${path}${link.url.search}`;
};

// The title the user gave, else the article's, else the address.
export const titleOf = (link: Link) => link.title ?? link.article?.title ?? addressOf(link);

export const savedDateOf = (link: Link) => DateTime.toDate(link.savedAt);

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
			return link.failure === "not_fetched" ? "Not fetched yet" : "Couldn’t fetch the article";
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
