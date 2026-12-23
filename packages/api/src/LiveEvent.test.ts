import { assert, describe, it } from "@effect/vitest";
import { LinkId } from "@teka/domain";
import { Option, Schema } from "effect";
import { LinkChanged, LiveMessage } from "./LiveEvent.ts";

const id = "019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d3e";

describe("LiveMessage", () => {
	it("round-trips a LinkChanged", () => {
		const text = Schema.encodeSync(LiveMessage)(
			new LinkChanged({ id: LinkId.make(id), status: "ready" })
		);
		assert.deepStrictEqual(JSON.parse(text), { _tag: "LinkChanged", id, status: "ready" });
		const event = Schema.decodeUnknownSync(LiveMessage)(text);
		assert.instanceOf(event, LinkChanged);
		assert.strictEqual(event.status, "ready");
	});

	it("rejects an unknown kind of event", () => {
		const decoded = Schema.decodeUnknownOption(LiveMessage)(
			`{"_tag":"FolderChanged","id":"${id}"}`
		);
		assert.isTrue(Option.isNone(decoded));
	});
});
