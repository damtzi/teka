import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const saveLinkPopoverMeta = {
	component: "SaveLinkPopover",
	whenNotToUse: [
		{
			when: "Saving a link from anywhere but the top bar",
			why: "Its trigger is the shell's one primary Button; a second one would compete with it.",
			instead: 'Open this popover, or a <Button variant="outline"> that does'
		}
	],
	aliases: ["save link", "add link", "save link form", "save link sheet"],
	// Presentational: features/links/components/save-link.tsx owns the draft and the mutation.
	// `action` goes next to Save when the error has a way out, such as opening the link it found.
	// layout="sheet" below md (a bottom sheet with the same form), with the "+" icon Button as trigger.
	example:
		'<SaveLinkPopover trigger={<Button size="sm"><Plus data-icon="inline-start" />Save link</Button>} open={open} onOpenChange={setOpen} url={url} onUrlChange={setUrl} saving={save.isPending} error={message} folder="No folder" folderPicker={({ sheet, close }) => <FolderPicker userId={userId} sheet={sheet} selected={null} onPick={setFolder} onDone={close} />} onSubmit={() => save.mutate(url)} />',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
