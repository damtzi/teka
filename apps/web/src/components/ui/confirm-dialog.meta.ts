import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const confirmDialogMeta = {
	component: "ConfirmDialog",
	whenNotToUse: [
		{
			when: "Something that can be undone, such as archiving a link or deleting a note",
			why: "A question on every change slows the user down.",
			instead: "do it at once, with toast() and an Undo action"
		}
	],
	aliases: ["alert dialog", "confirmation", "delete dialog", "are you sure"],
	// Cancel has the focus when it opens, so Enter can't delete by accident. For what a click alone shouldn't do,
	// such as deleting the account, put a password <Field> in it and pass `canConfirm`.
	example:
		'<ConfirmDialog open={open} onOpenChange={setOpen} title="Delete “Reading list”?" description="Its 24 links stay in your library, without a folder. This can’t be undone." confirm="Delete folder" workingLabel="Deleting…" working={remove.isPending} error={error} onConfirm={remove.mutate} />',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
