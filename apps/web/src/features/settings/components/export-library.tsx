import { useMutation } from "@tanstack/react-query";
import { Download, LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "#components/ui/button.tsx";
import { SettingsRow } from "#components/ui/settings-row.tsx";
import {
	collectLibrary,
	downloadFile,
	fileNameOf,
	toFileText
} from "#features/settings/api/export-library.ts";
import { runtime } from "#lib/runtime.ts";

const count = (number: number, what: string) => `${number} ${number === 1 ? what : `${what}s`}`;

// Makes the file and hands it to the browser. Leaving the page stops it. Paper: "Settings – states".
export function ExportLibrary() {
	const [soFar, setSoFar] = useState(0);
	const stop = useRef<AbortController>(null);
	useEffect(() => () => stop.current?.abort(), []);
	const run = useMutation({
		mutationFn: async () => {
			setSoFar(0);
			const { signal } = (stop.current = new AbortController());
			const library = await runtime.runPromise(collectLibrary(setSoFar), { signal });
			const name = fileNameOf(library.exportedAt);
			downloadFile(name, toFileText(library));
			const notes = library.links.reduce((total, link) => total + link.notes.length, 0);
			return `Saved ${count(library.links.length, "link")} and ${count(notes, "note")} to ${name}.`;
		}
	});
	return (
		<SettingsRow
			label="Export your library"
			description={
				run.isPending
					? soFar === 0
						? "Collecting your library…"
						: `Collecting your library: ${count(soFar, "link")} so far.`
					: (run.data ??
						"Download your links, notes, folders and tags as a JSON file, without article text.")
			}
			error={run.isError ? "Couldn’t export your library. Try again." : undefined}
		>
			<Button
				variant="outline"
				size="sm"
				className="max-md:h-9"
				disabled={run.isPending}
				onClick={() => run.mutate()}
			>
				{run.isPending ? (
					<LoaderCircle data-icon="inline-start" className="animate-spin" />
				) : (
					<Download data-icon="inline-start" />
				)}
				{run.isPending ? "Exporting…" : run.isSuccess ? "Export again" : "Export"}
			</Button>
		</SettingsRow>
	);
}
