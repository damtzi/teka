// How Home and the reader show when a link was saved. Days follow the user's time zone.

export type Day = "Today" | "Yesterday" | "Earlier";

const startOfDay = (date: Date) =>
	new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

const DAY = 24 * 60 * 60 * 1000;

// Which group of the list a date falls in. Dates in the future (a clock that is behind) count as
// today.
export const dayOf = (date: Date, now: Date): Day => {
	const days = Math.round((startOfDay(now) - startOfDay(date)) / DAY);
	return days <= 0 ? "Today" : days === 1 ? "Yesterday" : "Earlier";
};

// Consecutive items of a list sorted newest first, grouped by `dayOf`. Groups keep the list's order
// and leave out the days with no items.
export const groupByDay = <A>(
	items: ReadonlyArray<A>,
	dateOf: (item: A) => Date,
	now: Date
): ReadonlyArray<{ readonly day: Day; readonly items: ReadonlyArray<A> }> => {
	const groups: Array<{ day: Day; items: Array<A> }> = [];
	for (const item of items) {
		const day = dayOf(dateOf(item), now);
		const last = groups.at(-1);
		if (last?.day === day) last.items.push(item);
		else groups.push({ day, items: [item] });
	}
	return groups;
};

const monthDay = (date: Date, now: Date, locale: string | undefined) =>
	date.toLocaleDateString(locale, {
		month: "short",
		day: "numeric",
		year: date.getFullYear() === now.getFullYear() ? undefined : "numeric"
	});

const time = (date: Date, locale: string | undefined) =>
	date.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });

// A list row's short date: "Just now", "5 min ago", "2h ago", "Yesterday", "Dec 12", or
// "Dec 12, 2025" in another year.
export const shortSavedAt = (date: Date, now: Date, locale?: string) => {
	const day = dayOf(date, now);
	if (day === "Yesterday") return "Yesterday";
	if (day === "Earlier") return monthDay(date, now, locale);
	const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
	if (minutes < 1) return "Just now";
	if (minutes < 60) return `${minutes} min ago`;
	return `${Math.floor(minutes / 60)}h ago`;
};

// The reader's date with the time: "Today at 13:02", "Yesterday at 09:15", "Dec 12 at 18:40".
export const longSavedAt = (date: Date, now: Date, locale?: string) => {
	const day = dayOf(date, now);
	const on = day === "Earlier" ? monthDay(date, now, locale) : day;
	return `${on} at ${time(date, locale)}`;
};
