import { assert, describe, it } from "vitest";
import { dayOf, groupByDay, longSavedAt, shortSavedAt } from "./dates.ts";

// Local times, so the tests pass in every time zone.
const now = new Date(2026, 11, 22, 14, 0);
const at = (day: number, hour: number, minute = 0, year = 2026) =>
	new Date(year, 11, day, hour, minute);

describe("dayOf", () => {
	it("splits at local midnight", () => {
		assert.strictEqual(dayOf(at(22, 0, 0), now), "Today");
		assert.strictEqual(dayOf(at(21, 23, 59), now), "Yesterday");
		assert.strictEqual(dayOf(at(21, 0, 0), now), "Yesterday");
		assert.strictEqual(dayOf(at(20, 23, 59), now), "Earlier");
	});

	it("counts a date in the future as today", () => {
		assert.strictEqual(dayOf(at(23, 9), now), "Today");
	});
});

describe("groupByDay", () => {
	it("groups a newest-first list and leaves out empty days", () => {
		const dates = [at(22, 12), at(22, 9), at(19, 9), at(2, 9)];
		const groups = groupByDay(dates, (date) => date, now);
		assert.deepStrictEqual(
			groups.map((group) => [group.day, group.items.length]),
			[
				["Today", 2],
				["Earlier", 2]
			]
		);
	});

	it("returns no groups for an empty list", () => {
		assert.deepStrictEqual(
			groupByDay([], (date: Date) => date, now),
			[]
		);
	});
});

describe("shortSavedAt", () => {
	it.each([
		[new Date(2026, 11, 22, 13, 59, 30), "Just now"],
		[at(22, 13, 59, 2026), "1 min ago"],
		[at(22, 13, 55, 2026), "5 min ago"],
		[at(22, 12, 0, 2026), "2h ago"],
		[at(21, 18, 0, 2026), "Yesterday"],
		[at(12, 9, 0, 2026), "Dec 12"],
		[at(12, 9, 0, 2025), "Dec 12, 2025"]
	])("%s → %s", (date, expected) => {
		assert.strictEqual(shortSavedAt(date, now, "en-US"), expected);
	});
});

describe("longSavedAt", () => {
	it.each([
		[at(22, 13, 2), "Today at 1:02 PM"],
		[at(21, 9, 15), "Yesterday at 9:15 AM"],
		[at(12, 18, 40), "Dec 12 at 6:40 PM"]
	])("%s → %s", (date, expected) => {
		assert.strictEqual(longSavedAt(date, now, "en-US"), expected);
	});

	it("follows the locale's clock", () => {
		assert.strictEqual(longSavedAt(at(22, 13, 2), now, "en-GB"), "Today at 13:02");
	});
});
