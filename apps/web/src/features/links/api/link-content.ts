import { queryOptions } from "@tanstack/react-query";
import type { LinkId } from "@teka/domain";
import DOMPurify from "dompurify";
import { Effect, Schema } from "effect";
import { ApiClient } from "#lib/api-client.ts";
import { runtime } from "#lib/runtime.ts";

// The article couldn't be loaded, such as when the network or the Worker is down.
export class ContentUnavailable extends Schema.TaggedError<ContentUnavailable>()(
	"ContentUnavailable",
	{}
) {}

// The server cleans articles before storing them; DOMPurify cleans them again before they reach the
// page (ADR 8), so a bug in one layer is not an XSS hole. Links keep the `target` and `rel` the server
// set.
const clean = (html: string) =>
	DOMPurify.sanitize(html, {
		ALLOWED_URI_REGEXP: /^https?:/i,
		ADD_ATTR: ["target"],
		FORBID_TAGS: ["style", "form", "input", "button"]
	});

// A link's cleaned article. Fails with `ContentNotReady` while it is not `ready`, `LinkNotFound`,
// `Unauthorized` or `ContentUnavailable`.
export const getLinkContent = (id: LinkId) =>
	ApiClient.use((client) => client.links.content({ params: { id } })).pipe(
		Effect.map((content) => ({ ...content, html: clean(content.html) })),
		Effect.catchTags({
			BadRequestProblem: () => Effect.fail(new ContentUnavailable()),
			InternalServerErrorProblem: () => Effect.fail(new ContentUnavailable()),
			HttpClientError: () => Effect.fail(new ContentUnavailable()),
			SchemaError: () => Effect.fail(new ContentUnavailable())
		})
	);

// Its own key under the link's, never seeded from the list: the list carries no bodies. An article
// doesn't change once fetched, so it stays fresh until a refetch invalidates `["links", userId]`.
export const linkContentQuery = (userId: string, id: LinkId) =>
	queryOptions({
		queryKey: ["links", userId, "link", id, "content"],
		queryFn: ({ signal }) => runtime.runPromise(getLinkContent(id), { signal }),
		staleTime: Infinity,
		retry: false
	});

// Retry (or Fetch, for links saved before articles were fetched). Fails with `AlreadyFetching`,
// `LinkNotFound`, `Unauthorized` or `ContentUnavailable`.
export const refetchLink = (id: LinkId) =>
	ApiClient.use((client) => client.links.refetch({ params: { id } })).pipe(
		Effect.catchTags({
			BadRequestProblem: () => Effect.fail(new ContentUnavailable()),
			InternalServerErrorProblem: () => Effect.fail(new ContentUnavailable()),
			HttpClientError: () => Effect.fail(new ContentUnavailable()),
			SchemaError: () => Effect.fail(new ContentUnavailable())
		})
	);
