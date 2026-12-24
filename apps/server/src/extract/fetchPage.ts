import type { FetchFailure } from "@teka/domain";
import { Data, Effect, Stream } from "effect";
import { HttpClient, HttpClientRequest } from "effect/http";
import { type Article, extractArticle } from "./article.ts";

// Fetching a saved page politely and deciding what happened (ADR 8): an honest user agent, a
// 10 second timeout, at most 5 MB of HTML. Runs on any `HttpClient`, so tests answer with a fake.

export const userAgent = "Mozilla/5.0 (compatible; TekaBot/1.0; +https://github.com/damtzi/teka)";
const timeout = "10 seconds";
const maxHtmlBytes = 5 * 1024 * 1024;
// A D1 row is at most 2 MB; leave room for the metadata.
export const maxArticleBytes = 1_900_000;

/** How fetching one link ended. Only `Transient` (an error, not an outcome) is worth another try. */
export type Outcome = Data.TaggedEnum<{
	Ready: { readonly article: Article };
	Failed: { readonly status: "failed" | "blocked"; readonly failure: FetchFailure };
	TooLarge: {};
}>;
export const Outcome = Data.taggedEnum<Outcome>();

/** A timeout, a network error, a 408, 429 or 5xx: the queue retries the message. */
export class Transient extends Data.TaggedError("Transient")<{ readonly reason: string }> {
	// The queue logs only an error's message, so say why there.
	override get message() {
		return this.reason;
	}
}

const failed = (status: "failed" | "blocked", failure: FetchFailure) =>
	Outcome.Failed({ status, failure });

// Cloudflare's and similar bot walls answer 403 or 503 with a challenge page.
const botWall = (html: string) =>
	/<title>\s*(Just a moment|Attention Required|Access denied)/i.test(html) ||
	html.includes("cf-browser-verification") ||
	html.includes("challenge-platform");

// Reads at most `max` bytes, then stops: a 50 MB page never fills memory.
const readCapped = (stream: Stream.Stream<Uint8Array, unknown>, max: number) =>
	stream.pipe(
		Stream.runFold(
			() => ({ chunks: [] as Array<Uint8Array<ArrayBuffer>>, size: 0 }),
			(acc, chunk) => {
				if (acc.size <= max) acc.chunks.push(new Uint8Array(chunk));
				acc.size += chunk.byteLength;
				return acc;
			}
		),
		Effect.map(({ chunks, size }) => (size > max ? null : new Blob(chunks)))
	);

export const fetchPage = Effect.fn("fetchPage")(function* (url: string) {
	const client = yield* HttpClient.HttpClient;
	const response = yield* client
		.execute(
			HttpClientRequest.get(url).pipe(
				HttpClientRequest.setHeaders({
					"user-agent": userAgent,
					accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1"
				})
			)
		)
		.pipe(
			Effect.timeout(timeout),
			Effect.catch((error) => Effect.fail(new Transient({ reason: String(error) })))
		);

	const status = response.status;
	if (status === 408 || status === 429 || status >= 500) {
		// A bot wall on 503 never clears by waiting.
		const text = yield* response.text.pipe(Effect.orElseSucceed(() => ""));
		if (botWall(text)) return failed("blocked", "refused");
		return yield* new Transient({ reason: `HTTP ${status}` });
	}
	if (status === 404 || status === 410) return failed("failed", "not_found");
	if (status === 401 || status === 403 || status === 451) return failed("blocked", "refused");
	if (status < 200 || status >= 300) return failed("failed", "unreachable");

	const type = response.headers["content-type"] ?? "";
	if (!/text\/html|application\/xhtml\+xml/i.test(type)) return failed("blocked", "not_html");

	const blob = yield* readCapped(response.stream, maxHtmlBytes).pipe(
		Effect.timeout(timeout),
		Effect.catch((error) => Effect.fail(new Transient({ reason: String(error) })))
	);
	if (blob === null) return Outcome.TooLarge();
	const html = yield* Effect.promise(() => blob.text());
	if (botWall(html)) return failed("blocked", "refused");

	// After redirects, relative links resolve against where the page really is.
	const article = extractArticle(html, response.url || url);
	if (article === null) return failed("blocked", "no_article");
	if (new TextEncoder().encode(article.html).byteLength > maxArticleBytes) {
		return Outcome.TooLarge();
	}
	return Outcome.Ready({ article });
});
