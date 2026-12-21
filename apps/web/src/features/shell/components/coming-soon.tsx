import type { LucideIcon } from "lucide-react";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle
} from "#components/ui/empty.tsx";

// A page that is in the sidebar but not built yet, centered in the main panel. Paper: App shell,
// "Coming soon".
export function ComingSoon({
	icon: Icon,
	title,
	description
}: {
	readonly icon: LucideIcon;
	readonly title: string;
	readonly description: string;
}) {
	return (
		<Empty>
			<EmptyHeader>
				<EmptyMedia variant="icon">
					<Icon />
				</EmptyMedia>
				<EmptyTitle>
					<h1>{title}</h1>
				</EmptyTitle>
				<EmptyDescription>{description}</EmptyDescription>
			</EmptyHeader>
		</Empty>
	);
}
