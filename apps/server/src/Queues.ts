import * as Cloudflare from "@alchemy.run/cloudflare";

// Links waiting to be fetched (ADR 8). The free plan keeps messages 24 hours.
export const FetchLinksQueue = Cloudflare.Queues.Queue("FetchLinks");

// Messages whose retries ran out. Its consumer marks the link `failed`.
export const FetchLinksDeadLetters = Cloudflare.Queues.Queue("FetchLinksDeadLetters");
