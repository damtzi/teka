import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const itemMeta = {
	component: "Item",
	whenNotToUse: [
		{
			when: "A single standalone block of content",
			why: "Item is a row in a list and has little padding of its own.",
			instead: "<Card>"
		}
	],
	aliases: ["list item", "row", "list row"],
	// To make the whole row a link, render it as one: <Item render={<a href={url} />}>. Wrap the rows in
	// <ItemGroup>, which has role="list".
	example:
		'<ItemGroup><Item render={<a href="https://example.com" />}><ItemContent><ItemTitle>Example</ItemTitle><ItemDescription>example.com</ItemDescription></ItemContent></Item></ItemGroup>',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
