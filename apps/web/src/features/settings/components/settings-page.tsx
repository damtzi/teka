import { useId, type ReactNode } from "react";
import { Button } from "#components/ui/button.tsx";
import { Kbd } from "#components/ui/kbd.tsx";
import { Separator } from "#components/ui/separator.tsx";
import { SettingsRow } from "#components/ui/settings-row.tsx";
import { Switch } from "#components/ui/switch.tsx";
import type { Session } from "#features/auth/api/auth.ts";
import { useSignOut } from "#features/auth/components/use-sign-out.ts";
import {
	setReadingPreferences,
	useReadingPreferences
} from "#features/settings/api/reading-preferences.ts";
import { keysOf, shortcutGroups, shortcuts } from "#lib/shortcuts.ts";
import { LogOut } from "lucide-react";
import { DeleteAccount } from "./delete-account.tsx";
import { ExportLibrary } from "./export-library.tsx";
import { ProfileName } from "./profile-name.tsx";

// `/settings` (ADR 14): one column in the main panel. Paper: the Settings page.
export function SettingsPage({ user }: { readonly user: Session["user"] }) {
	return (
		<div className="min-h-0 flex-1 overflow-y-auto">
			<div className="mx-auto flex w-full max-w-172 flex-col gap-9 px-4 pt-6 pb-12 md:gap-10 md:px-6 md:pt-8 md:pb-16 lg:pt-14">
				<h1 className="text-xl font-semibold tracking-tight">Settings</h1>
				<Section title="Profile">
					<div className="flex flex-col gap-5 pt-4">
						<ProfileName name={user.name} />
						<dl className="flex flex-col gap-1 text-sm">
							<dt className="font-medium text-content-tertiary">Email</dt>
							<dd className="wrap-anywhere">{user.email}</dd>
							<dd className="text-content-secondary">
								You sign in with it. It can’t be changed yet.
							</dd>
						</dl>
					</div>
				</Section>
				<Reading userId={user.id} />
				{/* Phones have no keyboard to use them with. */}
				<Section title="Keyboard shortcuts" className="max-md:hidden">
					{shortcutGroups.map(([group, ids]) => (
						<div key={group} className="flex flex-col pt-3">
							<h3 className="pb-1 text-xs font-medium text-content-tertiary">{group}</h3>
							<dl>
								{ids.map((id) => (
									<div key={id} className="flex h-9 items-center justify-between gap-6 text-sm">
										<dt>{shortcuts[id].label}</dt>
										<dd className="flex">
											<Kbd>{keysOf(id)}</Kbd>
										</dd>
									</div>
								))}
							</dl>
						</div>
					))}
				</Section>
				<Section title="Your data">
					<ExportLibrary />
				</Section>
				<Section title="Account">
					<SignOut />
					<Separator />
					<DeleteAccount userId={user.id} />
				</Section>
			</div>
		</div>
	);
}

function Section({
	title,
	className = "",
	children
}: {
	readonly title: string;
	readonly className?: string;
	readonly children: ReactNode;
}) {
	const id = useId();
	return (
		<section aria-labelledby={id} className={className}>
			<h2 id={id} className="pb-1 text-lg font-semibold">
				{title}
			</h2>
			{children}
		</section>
	);
}

function Reading({ userId }: { readonly userId: string }) {
	const { openInReader, showDetails } = useReadingPreferences(userId);
	const id = useId();
	return (
		<Section title="Reading">
			<SettingsRow
				htmlFor={`${id}-reader`}
				label="Open links in the reader"
				description="Clicking a saved link opens it in Teka. Turn off to open the original site."
			>
				<Switch
					id={`${id}-reader`}
					checked={openInReader}
					onCheckedChange={(checked) => setReadingPreferences(userId, { openInReader: checked })}
				/>
			</SettingsRow>
			<Separator />
			<SettingsRow
				htmlFor={`${id}-details`}
				label="Show the details panel"
				description="On wide screens, notes and details open next to the article."
			>
				<Switch
					id={`${id}-details`}
					checked={showDetails}
					onCheckedChange={(checked) => setReadingPreferences(userId, { showDetails: checked })}
				/>
			</SettingsRow>
		</Section>
	);
}

function SignOut() {
	const signOut = useSignOut();
	return (
		<SettingsRow label="Sign out" description="Sign out of Teka on this device.">
			<Button
				variant="outline"
				size="sm"
				className="max-md:h-9"
				disabled={signOut.isPending}
				onClick={() => signOut.mutate()}
			>
				<LogOut data-icon="inline-start" />
				Sign out
			</Button>
		</SettingsRow>
	);
}
