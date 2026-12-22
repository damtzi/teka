import type { Link } from "@teka/domain";
import { DateTime } from "effect";

// How a link reads in the list and the reader.

// "www.inkandswitch.com" → "inkandswitch.com".
export const siteOf = (link: Link) => link.url.hostname.replace(/^www\./, "");

// The address without the scheme: "inkandswitch.com/local-first/".
export const addressOf = (link: Link) => {
	const path = link.url.pathname === "/" ? "" : link.url.pathname;
	return `${siteOf(link)}${path}${link.url.search}`;
};

// Links saved without a title (before stage 3 fetches it) show their address.
export const titleOf = (link: Link) => link.title ?? addressOf(link);

export const savedDateOf = (link: Link) => DateTime.toDate(link.savedAt);
