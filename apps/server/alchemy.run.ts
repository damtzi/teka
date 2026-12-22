import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Alchemy from "alchemy";
import { Effect } from "effect";
import { Database } from "./src/Database.ts";
import { FetchLinksDeadLetters, FetchLinksQueue } from "./src/Queues.ts";
import Worker from "./src/Worker.ts";

export default Alchemy.Stack(
	"Teka",
	{ providers: Cloudflare.providers(), state: Alchemy.localState() },
	Effect.gen(function* () {
		yield* Database;
		yield* FetchLinksQueue;
		yield* FetchLinksDeadLetters;
		const worker = yield* Worker;
		return { url: worker.url };
	})
);
