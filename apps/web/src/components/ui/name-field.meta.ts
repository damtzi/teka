import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const nameFieldMeta = {
	component: "NameField",
	whenNotToUse: [
		{
			when: "A field in a form that is submitted as a whole",
			why: "NameField saves by itself, on Enter or when it loses focus.",
			instead: "<Field> with an <Input>"
		}
	],
	aliases: ["rename", "new folder", "new tag", "inline edit", "inline name"],
	// It keeps the text itself. Unmount it once saved; pass `error` to keep it open and say why not.
	example:
		'<NameField label="New folder" icon={<Folder />} placeholder="Folder name" maxLength={50} saving={create.isPending} error={error} onSave={create.mutate} onCancel={close} />',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
