import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type { CSSProperties } from "react";
import { buttonMeta } from "./button.meta.ts";

// From shadcn's base-nova Button, moved onto DESIGN.md's roles. Dark mode comes from the roles, so
// there are no `dark:` overrides. Navigation is a `<Link>`, not a Button (see button.meta.ts).
const buttonVariants = cva(
	"group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-accent focus-visible:ring-3 focus-visible:ring-accent/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-danger aria-invalid:ring-3 aria-invalid:ring-danger/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
	{
		variants: {
			variant: {
				default: "bg-accent-fill text-content-on-accent hover:bg-accent-fill/90",
				outline:
					"border-border-strong bg-surface-page text-content-primary hover:bg-surface-sunken aria-expanded:bg-surface-sunken",
				secondary:
					"bg-surface-sunken text-content-primary hover:bg-[color-mix(in_oklch,var(--surface-sunken),var(--content-primary)_5%)] aria-expanded:bg-surface-sunken",
				ghost: "text-content-primary hover:bg-surface-sunken aria-expanded:bg-surface-sunken",
				destructive:
					"bg-danger/10 text-danger hover:bg-danger/20 focus-visible:border-danger/40 focus-visible:ring-danger/20"
			},
			size: {
				default:
					"h-8 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
				xs: "h-6 gap-1 rounded-md px-2 text-xs has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
				sm: "h-7 gap-1 rounded-md px-2.5 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
				lg: "h-9 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
				icon: "size-8",
				"icon-xs": "size-6 rounded-md [&_svg:not([class*='size-'])]:size-3",
				"icon-sm": "size-7 rounded-md",
				"icon-lg": "size-9"
			}
		},
		defaultVariants: {
			variant: "default",
			size: "default"
		}
	}
);

function Button({
	className,
	variant = "default",
	size = "default",
	...props
}: Omit<ButtonPrimitive.Props, "style"> &
	VariantProps<typeof buttonVariants> & {
		/** Layout only. The Button owns its look: use `variant` and `size`. */
		readonly style?: Pick<CSSProperties, (typeof buttonMeta.allowedStyles)[number]>;
	}) {
	return (
		<ButtonPrimitive
			data-slot="button"
			className={cn(buttonVariants({ variant, size, className }))}
			{...props}
		/>
	);
}

export { Button, buttonVariants };
