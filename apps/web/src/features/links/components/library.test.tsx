import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, assert, it, vi } from "vitest";
import { Library } from "./library.tsx";

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

it("keeps the draft and shows why a save failed", async () => {
	// The Worker: an empty library, and the link is already saved.
	vi.stubGlobal("fetch", async (_input: RequestInfo | URL, init?: RequestInit) =>
		(init?.method ?? "GET") === "POST"
			? Response.json(
					{ _tag: "LinkAlreadySaved", linkId: "019aef3c-7a10-7c3e-9d2b-4f6a8b1c2d3e" },
					{ status: 409 }
				)
			: Response.json({ links: [], nextCursor: null })
	);
	render(
		<QueryClientProvider client={new QueryClient()}>
			<Library userId="user-1" />
		</QueryClientProvider>
	);
	await screen.findByText("No links yet.");

	const url = screen.getByLabelText("URL") as HTMLInputElement;
	fireEvent.change(url, { target: { value: "https://example.com" } });
	fireEvent.submit(url.form!);

	assert.strictEqual(
		(await screen.findByRole("alert")).textContent,
		"You already saved this link."
	);
	assert.strictEqual(url.value, "https://example.com");
	assert.isFalse(url.disabled);
});
