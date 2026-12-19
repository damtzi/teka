import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const avatarMeta = {
	component: "Avatar",
	whenNotToUse: [
		{
			when: "An icon or a site's favicon",
			why: "Avatar stands for a person: it is round and has initials as a fallback.",
			instead: 'A lucide-react icon, or an <img> inside <ItemMedia variant="image">'
		}
	],
	aliases: ["profile picture", "user image", "initials"],
	example: "<Avatar><AvatarFallback>AL</AvatarFallback></Avatar>",
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
