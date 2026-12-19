import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const cardMeta = {
	component: "Card",
	whenNotToUse: [
		{
			when: "Rows in a list",
			why: "A card per row adds borders and shadows that make a list noisy.",
			instead: "<Item> inside an <ItemGroup>"
		},
		{
			when: "Grouping a section of a page",
			why: "Teka is mostly white space: headings and spacing separate sections.",
			instead: "A <section> with a heading"
		}
	],
	aliases: ["panel", "box", "container"],
	example:
		"<Card><CardHeader><CardTitle>Sign in</CardTitle><CardDescription>Welcome back.</CardDescription></CardHeader><CardContent>…</CardContent></Card>",
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
