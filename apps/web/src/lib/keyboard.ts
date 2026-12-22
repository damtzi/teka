// Helpers for the global keyboard shortcuts (`/`, `j`, `k`, `Esc`, `⇧F`).

// Whether a key press is typing into a field, where letters and `/` must stay characters.
export const isTyping = (target: EventTarget | null) =>
	target instanceof HTMLElement &&
	(target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

// Whether a dialog, sheet, popover or menu is open. Its own keys (such as `Esc` to close it) come
// first, so the page's shortcuts wait until it closes.
export const overlayOpen = () =>
	document.querySelector('[role="dialog"], [role="menu"], [role="alertdialog"]') !== null;

// Whether the page's shortcuts should ignore this key press: typing, a modifier (other than
// Shift), or an open overlay.
export const ignoreShortcut = (event: KeyboardEvent) =>
	event.defaultPrevented ||
	event.metaKey ||
	event.ctrlKey ||
	event.altKey ||
	isTyping(event.target) ||
	overlayOpen();
