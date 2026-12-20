import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const toasterMeta = {
	component: "Toaster",
	whenNotToUse: [
		{
			when: "An error the user must act on, such as a failed save",
			why: "A toast disappears on its own, so the user can miss it.",
			instead: '<Alert variant="destructive"> next to what failed'
		}
	],
	aliases: ["toast", "snackbar", "notification", "undo"],
	// Mounted once in the root layout. Show one with toast() from "sonner", e.g. after archiving:
	// toast("Archived", { action: { label: "Undo", onClick: unarchive } })
	example: "<Toaster />",
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
