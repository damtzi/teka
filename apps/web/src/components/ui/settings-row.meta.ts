import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const settingsRowMeta = {
	component: "SettingsRow",
	whenNotToUse: [
		{
			when: "A value the user types, such as their name",
			why: "The field needs the full width, with its label above it.",
			instead: "<Field> with an <Input>"
		}
	],
	aliases: ["setting", "preference", "option row"],
	// A <Separator /> goes between rows. Buttons in it are `size="sm"` with `max-md:h-9`.
	example:
		'<SettingsRow htmlFor="open-in-reader" label="Open links in the reader" description="Clicking a saved link opens it in Teka."><Switch id="open-in-reader" checked={checked} onCheckedChange={setChecked} /></SettingsRow>',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
