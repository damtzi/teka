import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const dropdownMenuMeta = {
	component: "DropdownMenu",
	whenNotToUse: [
		{
			when: "Choosing a value for a form field",
			why: "A menu runs actions; it does not hold a value or submit with the form.",
			instead: "<Select> or <NativeSelect> (install with `shadcn add`)"
		},
		{
			when: "Only one or two actions",
			why: "Hiding them behind a click makes them harder to find.",
			instead: "<Button>s shown inline"
		}
	],
	aliases: ["menu", "account menu", "overflow menu", "more actions"],
	// The trigger renders a Button so it gets the Button's focus ring and sizes.
	example:
		'<DropdownMenu><DropdownMenuTrigger render={<Button variant="ghost" size="icon" />}><Avatar size="sm"><AvatarFallback>AL</AvatarFallback></Avatar></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuLabel>ada@example.com</DropdownMenuLabel><DropdownMenuSeparator /><DropdownMenuItem>Sign out</DropdownMenuItem></DropdownMenuContent></DropdownMenu>',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
