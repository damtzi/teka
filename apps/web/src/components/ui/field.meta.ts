import { layoutStyles, type ComponentMeta } from "#lib/component-meta.ts";

export const fieldMeta = {
	component: "Field",
	whenNotToUse: [
		{
			when: "Laying out content that is not a form control",
			why: 'Field adds role="group" and form semantics.',
			instead: "A plain <div> with flex or grid classes"
		}
	],
	aliases: ["form field", "form row", "form group"],
	// FieldGroup stacks Fields with a consistent gap. Mark an invalid field with data-invalid on the Field and
	// aria-invalid on the control; FieldError renders nothing when it has no children or errors.
	example:
		'<FieldGroup><Field data-invalid><FieldLabel htmlFor="email">Email</FieldLabel><Input id="email" type="email" aria-invalid /><FieldError>Enter a valid email.</FieldError></Field></FieldGroup>',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;

export const fieldLabelMeta = {
	component: "FieldLabel",
	whenNotToUse: [
		{
			when: "A heading for a group of fields",
			why: "A label names one control.",
			instead: "<FieldSet> with <FieldLegend>"
		}
	],
	limits: { maxLabelChars: 32 },
	example: '<FieldLabel htmlFor="title">Title</FieldLabel>',
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;

export const fieldErrorMeta = {
	component: "FieldError",
	whenNotToUse: [
		{
			when: "An error about the whole form or a failed request",
			why: "FieldError belongs to one field. A form-level error needs its own place above the actions.",
			instead: '<Alert variant="destructive">'
		}
	],
	example: "<FieldError>Enter a valid URL.</FieldError>",
	allowedStyles: layoutStyles
} as const satisfies ComponentMeta;
