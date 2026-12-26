import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const badgeVariants = cva(
	"group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-sm border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-all focus-visible:border-accent focus-visible:ring-[3px] focus-visible:ring-accent/50 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-danger aria-invalid:ring-danger/20 [&>svg]:pointer-events-none [&>svg]:size-3!",
	{
		variants: {
			variant: {
				default: "bg-accent-fill text-content-on-accent [a]:hover:brightness-95",
				secondary: "bg-fill-subtle text-content-secondary [a]:hover:text-content-primary",
				destructive: "bg-danger/10 text-danger focus-visible:ring-danger/20 [a]:hover:bg-danger/20",
				outline:
					"border-border-default text-content-primary [a]:hover:bg-fill-subtle [a]:hover:text-content-secondary",
				ghost: "hover:bg-fill-subtle hover:text-content-secondary",
				link: "text-accent underline-offset-4 hover:underline"
			},
			size: {
				default: "",
				// In a sheet, which shows below lg: 28px high to tap.
				touch: "h-7 text-sm lg:h-5 lg:text-xs"
			}
		},
		defaultVariants: {
			variant: "default",
			size: "default"
		}
	}
);

function Badge({
	className,
	variant = "default",
	size = "default",
	render,
	...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
	return useRender({
		defaultTagName: "span",
		props: mergeProps<"span">(
			{
				className: cn(badgeVariants({ variant, size }), className)
			},
			props
		),
		render,
		state: {
			slot: "badge",
			variant
		}
	});
}

export { Badge, badgeVariants };
