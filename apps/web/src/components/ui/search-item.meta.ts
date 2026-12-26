import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const searchItemMeta = {
	component: "SearchItem",
	whenNotToUse: [
		{
			when: "A saved link or a note in a list",
			why: "SearchItem only works inside the command menu, and shows where a search matched.",
			instead: "<SavedItem> or <NoteItem>"
		},
		{
			when: "A command or a name in a picker",
			why: "It has nothing to mark and no second line.",
			instead: "<CommandItem>"
		}
	],
	aliases: ["search result", "search row", "highlighted match"],
	// In a <CommandGroup heading="Links"> of a <Command shouldFilter={false}>.
	example:
		'<SearchItem value={`link-${id}`} icon={<Link2 />} title={[{ text: "Local", match: true }, { text: "-first software", match: false }]} detail={[{ text: "inkandswitch.com", match: false }]} onSelect={open} />',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
