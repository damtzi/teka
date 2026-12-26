import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, assert, it, vi } from "vitest";
import { SaveLink } from "./save-link.tsx";

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

it("keeps the popover and the draft open, and shows why a save failed", async () => {
	// The Worker: the link is already saved.
	vi.stubGlobal("fetch", async () =>
		Response.json(
			{
				_tag: "LinkAlreadySaved",
				linkId: "019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d3e",
				archived: false
			},
			{ status: 409 }
		)
	);
	render(
		<QueryClientProvider client={new QueryClient()}>
			<SaveLink userId="user-1" viewedFolder={null} />
		</QueryClientProvider>
	);

	fireEvent.click(screen.getByRole("button", { name: "Save link" }));
	const url = (await screen.findByLabelText("Link")) as HTMLInputElement;
	fireEvent.change(url, { target: { value: "https://example.com" } });
	fireEvent.submit(url.form!);

	assert.strictEqual(
		(await screen.findByRole("alert")).textContent,
		"You already saved this link."
	);
	assert.strictEqual(url.value, "https://example.com");
	assert.isFalse(url.disabled);
	assert.strictEqual(url.getAttribute("aria-invalid"), "true");
});
