import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const commandMeta = {
	component: "CommandDialog",
	whenNotToUse: [
		{
			when: "Picking a value for a form field",
			why: "The command menu runs actions and jumps to places; it does not hold a value.",
			instead: "<Combobox> or <Select> (install with `shadcn add`)"
		}
	],
	aliases: ["command menu", "command palette", "search", "cmd+k", "quick open"],
	example:
		'<CommandDialog open={open} onOpenChange={setOpen}><Command><CommandInput placeholder="Search your library…" /><CommandList><CommandEmpty>No results.</CommandEmpty><CommandGroup heading="Links"><CommandItem>Local-first software</CommandItem></CommandGroup></CommandList></Command></CommandDialog>',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
