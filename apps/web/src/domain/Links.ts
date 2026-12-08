import { Schema } from "effect";

// The list couldn't be loaded, such as when the network or the Worker is down.
export class LinksUnavailable extends Schema.TaggedError<LinksUnavailable>()(
	"LinksUnavailable",
	{}
) {}
