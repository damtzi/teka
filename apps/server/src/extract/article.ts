import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom/worker";

// The `article` extractor (ADR 8): Mozilla Readability on a linkedom DOM, then an allow-list that
// keeps only the tags and attributes the reader styles. A pure function of the HTML and the page's
// address, so tests run it on saved pages without the network.

export type Article = {
	readonly title: string | null;
	readonly author: string | null;
	readonly siteName: string | null;
	readonly publishedAt: string | null;
	readonly excerpt: string | null;
	readonly readingMinutes: number;
	/** Sanitized HTML. */
	readonly html: string;
};

// Tags kept in a stored article, with the attributes each may keep. Everything else is unwrapped
// (its text stays) or, for the tags in `dropped`, removed with its content.
const allowed: Record<string, ReadonlyArray<string>> = {
	p: [],
	br: [],
	hr: [],
	h2: [],
	h3: [],
	h4: [],
	h5: [],
	h6: [],
	ul: [],
	ol: ["start"],
	li: [],
	blockquote: [],
	pre: [],
	code: [],
	em: [],
	i: [],
	strong: [],
	b: [],
	s: [],
	del: [],
	sub: [],
	sup: [],
	mark: [],
	small: [],
	abbr: ["title"],
	a: ["href"],
	img: ["src", "alt", "width", "height"],
	figure: [],
	figcaption: [],
	table: [],
	thead: [],
	tbody: [],
	tr: [],
	th: ["colspan", "rowspan"],
	td: ["colspan", "rowspan"],
	dl: [],
	dt: [],
	dd: []
};

const dropped = new Set([
	"script",
	"style",
	"noscript",
	"iframe",
	"object",
	"embed",
	"form",
	"input",
	"button",
	"select",
	"textarea",
	"svg",
	"math",
	"template",
	"link",
	"meta",
	"base",
	"video",
	"audio",
	"canvas"
]);

// Only web addresses: no `javascript:`, `data:` or `vbscript:` in a link or an image.
const safeUrl = (value: string, base: string, images: boolean): string | null => {
	try {
		const url = new URL(value, base);
		if (url.protocol === "https:") return url.href;
		if (url.protocol === "http:") return images ? null : url.href;
		return null;
	} catch {
		return null;
	}
};

// Rewrites the tree in place: drops what is dangerous, unwraps what is unknown, strips attributes.
// Readability's article title is the page's `<h1>`, so an `<h1>` in the body becomes an `<h2>`.
const sanitize = (root: Element, base: string) => {
	const document = root.ownerDocument;
	const visit = (element: Element) => {
		// Copies of the live collections: the loop removes and replaces children as it goes.
		for (const child of Array.from(element.children)) {
			const tag = child.tagName.toLowerCase();
			if (dropped.has(tag)) {
				child.remove();
				continue;
			}
			visit(child);
			const kept = tag === "h1" ? "h2" : tag;
			const attributes = allowed[kept];
			if (attributes === undefined) {
				child.replaceWith(...child.childNodes);
				continue;
			}
			const replacement = kept === tag ? child : document.createElement(kept);
			for (const { name, value } of Array.from(child.attributes)) {
				if (replacement === child) child.removeAttribute(name);
				if (!attributes.includes(name)) continue;
				const clean =
					name === "href" || name === "src" ? safeUrl(value, base, name === "src") : value;
				if (clean !== null) replacement.setAttribute(name, clean);
			}
			if (kept === "a") {
				if (!replacement.hasAttribute("href")) {
					child.replaceWith(...child.childNodes);
					continue;
				}
				replacement.setAttribute("target", "_blank");
				replacement.setAttribute("rel", "noopener noreferrer nofollow");
			}
			if (kept === "img") {
				if (!replacement.hasAttribute("src")) {
					child.remove();
					continue;
				}
				replacement.setAttribute("loading", "lazy");
			}
			if (replacement !== child) {
				replacement.append(...child.childNodes);
				child.replaceWith(replacement);
			}
		}
	};
	visit(root);
};

// Readability's byline is the page's author text, which often carries more: "By Ann Lee",
// "Ann Lee, Bo Chen April 2019". Keep the names.
const authorOf = (byline: string | null) => {
	const months =
		/\s*(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}.*$/i;
	const name = byline
		?.replace(/^by\s+/i, "")
		.replace(months, "")
		.trim();
	return name === undefined || name === "" ? null : name;
};

// About 230 words a minute, the usual figure for reading on a screen.
const readingMinutes = (text: string) =>
	Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / 230));

const blank = (value: string | null | undefined) => {
	const trimmed = value?.replace(/\s+/g, " ").trim();
	return trimmed === undefined || trimmed === "" ? null : trimmed;
};

/** The readable article in a page, or `null` when the page has none (a paywall, a JS app). */
export const extractArticle = (html: string, url: string): Article | null => {
	const { document } = parseHTML(html);
	// Readability resolves relative links against `<base>`: point it at the page's final address.
	if (document.querySelector("base[href]") === null && document.head !== null) {
		const base = document.createElement("base");
		base.setAttribute("href", url);
		document.head.prepend(base);
	}
	const parsed = new Readability<Element>(document, {
		serializer: (node) => node as Element
	}).parse();
	if (parsed === null || parsed.content === null || parsed.content === undefined) return null;
	const text = blank(parsed.textContent);
	// Less than about one paragraph is not an article.
	if (text === null || text.length < 200) return null;

	sanitize(parsed.content, url);
	const title = blank(parsed.title);
	const excerpt = blank(parsed.excerpt);
	return {
		title,
		author: authorOf(blank(parsed.byline)),
		siteName: blank(parsed.siteName),
		publishedAt: blank(parsed.publishedTime),
		// Some pages' description is only their title: no excerpt then.
		excerpt: excerpt === title ? null : excerpt,
		readingMinutes: readingMinutes(text),
		html: parsed.content.innerHTML
	};
};
