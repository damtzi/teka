// The shape of every `*.meta.ts` next to a reusable component in `components/ui`. Agents read these
// before using a component, and `scripts/ds-validate.ts` enforces them.
export type ComponentMeta = {
	/** The exported component name, as used in JSX. */
	readonly component: string;
	/** Situations where another element fits better: what, why, and what to use instead. */
	readonly whenNotToUse: ReadonlyArray<{
		readonly when: string;
		readonly why: string;
		readonly instead: string;
	}>;
	/** Numeric limits the validator checks. A new kind of limit needs a validator change. */
	readonly limits?: {
		/** Longest literal string child. */
		readonly maxLabelChars?: number;
		/** At most `max` uses with `prop={value}` per file. */
		readonly maxPerView?: { readonly prop: string; readonly value: string; readonly max: number };
	};
	/** Other words for this component, so searches for them find it. */
	readonly aliases?: ReadonlyArray<string>;
	/** Raw HTML elements this component replaces at call sites. */
	readonly replaces?: ReadonlyArray<string>;
	/** The canonical call. */
	readonly example: string;
	/** Classes callers may pass in `className`, where the linter cannot check this component. */
	readonly allowedClasses?: ReadonlyArray<string>;
	/** Keys callers may pass in `style`. */
	readonly allowedStyles?: ReadonlyArray<string>;
};

/** The `style` keys that only place a component in its parent's layout, for `allowedStyles`. */
export const layoutStyles = [
	"margin",
	"marginBlock",
	"marginInline",
	"marginTop",
	"marginRight",
	"marginBottom",
	"marginLeft",
	"width",
	"minWidth",
	"maxWidth",
	"flex",
	"flexGrow",
	"flexShrink",
	"flexBasis",
	"alignSelf",
	"justifySelf",
	"order",
	"gridColumn",
	"gridRow"
] as const;
