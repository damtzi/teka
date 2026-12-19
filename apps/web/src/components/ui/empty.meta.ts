import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const emptyMeta = {
	component: "Empty",
	whenNotToUse: [
		{
			when: "Content that is still loading",
			why: "Empty says there is nothing; loading says there will be something.",
			instead: "A skeleton or spinner"
		}
	],
	aliases: ["empty state", "zero state", "blank slate"],
	example:
		'<Empty><EmptyHeader><EmptyMedia variant="icon"><Bookmark /></EmptyMedia><EmptyTitle>No links yet</EmptyTitle><EmptyDescription>Paste a URL above to save your first link.</EmptyDescription></EmptyHeader></Empty>',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
