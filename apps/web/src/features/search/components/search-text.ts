import type { LinkResult, MarkedText } from "@teka/domain";
import type { Group } from "#features/groups/api/groups.ts";
import { groupNameKey } from "#features/groups/api/groups.ts";
import type { GroupKind } from "#features/groups/api/group-view.ts";

// How search results read in the menu.

const hasMatch = (text: MarkedText | null): text is MarkedText =>
	text !== null && text.some((piece) => piece.match);

/** The site of a marked address: up to its first "/", "?" or "#". */
const hostOf = (address: MarkedText): MarkedText => {
	const host: Array<MarkedText[number]> = [];
	for (const piece of address) {
		const cut = piece.text.search(/[/?#]/);
		if (cut === -1) {
			host.push(piece);
			continue;
		}
		if (cut > 0) host.push({ ...piece, text: piece.text.slice(0, cut) });
		break;
	}
	return host;
};

const withAuthor = (site: MarkedText, author: MarkedText | null): MarkedText =>
	author === null ? site : [...site, { text: " · ", match: false }, ...author];

/**
 * A link's two lines. The second is the site and author, unless the match is only somewhere the row would
 * not show: then it is that place, so every result says why it is there.
 */
export const linkLines = (
	link: Pick<LinkResult, "title" | "address" | "site" | "author" | "excerpt">
): { readonly title: MarkedText; readonly detail: MarkedText } => {
	const title = link.title ?? link.address;
	const host = hostOf(link.address);
	const usual = withAuthor(host, link.author);
	if (hasMatch(title) || hasMatch(usual)) return { title, detail: usual };
	if (hasMatch(link.excerpt)) return { title, detail: link.excerpt };
	if (hasMatch(link.site)) return { title, detail: withAuthor(link.site, link.author) };
	return { title, detail: link.address };
};

/** The folders or tags whose name has the text, those that start with it first. At most three. */
export const findGroups = (
	kind: GroupKind,
	groups: ReadonlyArray<Group>,
	text: string
): ReadonlyArray<{ readonly group: Group; readonly name: MarkedText }> => {
	const key = groupNameKey(kind, text);
	if (key === "") return [];
	return groups
		.map((group) => ({ group, at: groupNameKey(kind, group.name).indexOf(key) }))
		.filter(({ at }) => at !== -1)
		.toSorted((a, b) => Number(a.at !== 0) - Number(b.at !== 0))
		.slice(0, 3)
		.map(({ group, at }) => ({
			group,
			name: [
				{ text: group.name.slice(0, at), match: false },
				{ text: group.name.slice(at, at + key.length), match: true },
				{ text: group.name.slice(at + key.length), match: false }
			].filter((piece) => piece.text !== "")
		}));
};
