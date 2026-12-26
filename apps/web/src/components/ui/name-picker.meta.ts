import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const namePickerMeta = {
	component: "NamePicker",
	whenNotToUse: [
		{
			when: "A short, fixed list of actions",
			why: "NamePicker finds and creates names; a menu of actions needs neither.",
			instead: "<DropdownMenu>"
		},
		{
			when: "Searching the library or running commands",
			why: "The command menu jumps to places and groups what it finds.",
			instead: "<CommandDialog>"
		}
	],
	aliases: [
		"folder picker",
		"tag picker",
		"combobox",
		"move to folder",
		"add tag",
		"find or create"
	],
	// Goes in a <NamePickerPopover trigger={<NamePickerButton value="Reading list" />} label="Folder: Reading
	// list">, or in a <BottomSheet> with `sheet`, opened by a <NamePickerButton look="wide">.
	example:
		'<NamePicker label="Folders" placeholder="Find or create a folder…" options={folders} selected={[folderId]} keyOf={folderNameKey} toName={toName} onPick={move} onCreate={createAndMove} />',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
