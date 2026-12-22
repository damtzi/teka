import { assert, describe, it } from "@effect/vitest";
import { extractArticle } from "./article.ts";

const paragraph =
	"Local-first software keeps the primary copy of your data on your own device. " +
	"It syncs with other devices when a network is there, and keeps working when it is not. ";

const page = (body: string, head = "") => `<!doctype html>
<html><head><title>Local-first software</title>
<meta name="author" content="Martin Kleppmann">
<meta property="og:site_name" content="Ink &amp; Switch">
<meta property="article:published_time" content="2019-04-01">
${head}</head>
<body><nav><a href="/">Home</a> <a href="/about">About</a></nav>
<article><h1>Local-first software</h1>${body}</article>
<footer>© Ink &amp; Switch</footer></body></html>`;

const article = (body: string) => {
	const result = extractArticle(page(body), "https://www.inkandswitch.com/local-first/");
	assert.isNotNull(result);
	return result!;
};

describe("extractArticle", () => {
	it("reads the article and its metadata", () => {
		const result = article(`<p>${paragraph.repeat(4)}</p><p>${paragraph.repeat(4)}</p>`);
		assert.strictEqual(result.title, "Local-first software");
		assert.strictEqual(result.author, "Martin Kleppmann");
		assert.strictEqual(result.siteName, "Ink & Switch");
		assert.strictEqual(result.publishedAt, "2019-04-01");
		assert.isAtLeast(result.readingMinutes, 1);
		assert.include(result.html, "Local-first software keeps");
		assert.notInclude(result.html, "About");
	});

	it("removes scripts, event handlers and dangerous links", () => {
		const result = article(
			`<p onclick="steal()">${paragraph.repeat(4)}<script>steal()</script>` +
				`<a href="javascript:steal()">bad</a> <a href="/essays">good</a>` +
				`<img src="data:image/png;base64,AAAA" onerror="steal()"><img src="/fig.png" alt="Figure"></p>` +
				`<iframe src="https://evil.example"></iframe><p style="color:red">${paragraph.repeat(3)}</p>`
		);
		assert.notInclude(result.html, "steal");
		assert.notInclude(result.html, "javascript:");
		assert.notInclude(result.html, "data:");
		assert.notInclude(result.html, "iframe");
		assert.notInclude(result.html, "style=");
		const good = /<a [^>]*>good<\/a>/.exec(result.html)?.[0] ?? "";
		assert.include(good, 'href="https://www.inkandswitch.com/essays"');
		assert.include(good, 'target="_blank"');
		assert.include(good, 'rel="noopener noreferrer nofollow"');
		assert.include(result.html, 'src="https://www.inkandswitch.com/fig.png"');
		// The text of an unsafe link stays, without the link.
		assert.include(result.html, "bad");
	});

	it("keeps the structure the reader styles", () => {
		const result = article(
			`<p>${paragraph.repeat(3)}</p><h2>Seven ideals</h2><ol><li>No spinners</li><li>The network is optional</li></ol>` +
				`<blockquote><p>The data is yours.</p></blockquote><pre><code>const doc = 1;</code></pre>` +
				`<div class="wrapper"><p>${paragraph.repeat(3)}</p></div>`
		);
		for (const tag of ["<h2>", "<ol>", "<li>", "<blockquote>", "<pre>", "<code>"]) {
			assert.include(result.html, tag);
		}
		assert.notInclude(result.html, "class=");
		assert.notInclude(result.html, "<div");
	});

	it("keeps only the names in the byline, and drops an excerpt that repeats the title", () => {
		const html = `<html><head><title>Notes</title><meta name="description" content="Notes"></head>
			<body><article><h1>Notes</h1><p class="byline">By Ann Lee, Bo Chen April 2019</p>
			<p>${paragraph.repeat(4)}</p><p>${paragraph.repeat(4)}</p></article></body></html>`;
		const result = extractArticle(html, "https://example.com/notes")!;
		assert.strictEqual(result.author, "Ann Lee, Bo Chen");
		assert.isNull(result.excerpt);
	});

	it("returns null for a page with no article", () => {
		const shell = `<!doctype html><html><head><title>App</title></head><body><div id="root"></div>
			<script src="/app.js"></script></body></html>`;
		assert.isNull(extractArticle(shell, "https://app.example/"));
	});
});
