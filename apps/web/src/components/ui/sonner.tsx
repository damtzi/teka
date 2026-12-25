import { CircleCheck, Info, LoaderCircle, OctagonX, TriangleAlert } from "lucide-react";
import type { CSSProperties } from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

// shadcn's Toaster, on DESIGN.md's roles. Dark mode follows the system setting, as the rest of the
// app does, so it uses theme="system" instead of shadcn's next-themes hook.
function Toaster(props: ToasterProps) {
	return (
		<Sonner
			theme="system"
			className="toaster group"
			icons={{
				success: <CircleCheck className="size-4" />,
				info: <Info className="size-4" />,
				warning: <TriangleAlert className="size-4" />,
				error: <OctagonX className="size-4" />,
				loading: <LoaderCircle className="size-4 animate-spin" />
			}}
			style={
				{
					"--normal-bg": "var(--surface-raised)",
					"--normal-text": "var(--content-primary)",
					"--normal-border": "var(--border-default)",
					"--border-radius": "var(--radius-lg)"
				} as CSSProperties
			}
			toastOptions={{
				classNames: {
					toast: "cn-toast font-sans! shadow-overlay",
					// Drawn as <Button variant="secondary" size="xs">, 36px high on phones. Sonner's own styles
					// load later, hence the `!`.
					actionButton:
						"h-6! rounded-md! bg-fill-subtle! px-2! text-xs! font-medium! text-content-primary! max-md:h-9! max-md:px-3!"
				}
			}}
			{...props}
		/>
	);
}

export { Toaster };
