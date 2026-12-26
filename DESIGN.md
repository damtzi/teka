---
version: alpha
name: Teka
description: A calm, personal library for saved links. Mostly white space and gray text, one cobalt accent used sparingly.
colors:
  neutral:
    "0": "oklch(1 0 0)"
    "50": "oklch(0.985 0 0)"
    "200": "oklch(0.922 0 0)"
    "400": "oklch(0.708 0 0)"
    "450": "oklch(0.62 0 0)"
    "500": "oklch(0.556 0 0)"
    "600": "oklch(0.439 0 0)"
    "800": "oklch(0.269 0 0)"
    "900": "oklch(0.205 0 0)"
    "950": "oklch(0.145 0 0)"
    "975": "oklch(0.12 0 0)"
  cobalt:
    "400": "oklch(0.61 0.165 259.7)"
    "500": "oklch(0.52 0.18 259.7)"
  red:
    "400": "oklch(0.704 0.19 22)"
    "600": "oklch(0.55 0.224 27)"
  light:
    surface-frame: "{colors.neutral.50}"
    surface-page: "{colors.neutral.0}"
    surface-raised: "{colors.neutral.0}"
    surface-sunken: "{colors.neutral.50}"
    content-primary: "{colors.neutral.950}"
    content-secondary: "{colors.neutral.600}"
    content-tertiary: "{colors.neutral.500}"
    content-on-accent: "{colors.neutral.0}"
    border-default: "{colors.neutral.200}"
    border-strong: "color-mix(in oklch, {colors.neutral.950} 22%, transparent)"
    fill-subtle: "color-mix(in oklch, {colors.neutral.950} 8%, transparent)"
    accent: "{colors.cobalt.500}"
    accent-fill: "{colors.cobalt.500}"
    danger: "{colors.red.600}"
  dark:
    surface-frame: "{colors.neutral.975}"
    surface-page: "{colors.neutral.950}"
    surface-raised: "{colors.neutral.900}"
    surface-sunken: "{colors.neutral.975}"
    content-primary: "{colors.neutral.50}"
    content-secondary: "{colors.neutral.400}"
    content-tertiary: "{colors.neutral.450}"
    content-on-accent: "{colors.neutral.0}"
    border-default: "{colors.neutral.800}"
    border-strong: "color-mix(in oklch, {colors.neutral.50} 22%, transparent)"
    fill-subtle: "color-mix(in oklch, {colors.neutral.50} 8%, transparent)"
    accent: "{colors.cobalt.400}"
    accent-fill: "{colors.cobalt.500}"
    danger: "{colors.red.400}"
fonts:
  sans: '"Geist Variable", ui-sans-serif, system-ui, sans-serif'
  mono: '"Geist Mono Variable", ui-monospace, monospace'
typography:
  xs: { fontFamily: "{fonts.sans}", fontSize: 0.75rem, lineHeight: 1rem }
  sm: { fontFamily: "{fonts.sans}", fontSize: 0.875rem, lineHeight: 1.25rem }
  base: { fontFamily: "{fonts.sans}", fontSize: 1rem, lineHeight: 1.5rem }
  lg: { fontFamily: "{fonts.sans}", fontSize: 1.25rem, lineHeight: 1.75rem }
  xl: { fontFamily: "{fonts.sans}", fontSize: 1.75rem, lineHeight: 2.25rem }
rounded:
  sm: 4px
  md: 6px
  lg: 10px
shadows:
  raised: "0 1px 2px 0 oklch(0 0 0 / 6%)"
  overlay: "0 8px 24px -4px oklch(0 0 0 / 12%), 0 2px 6px -2px oklch(0 0 0 / 8%)"
motion:
  fast: { duration: 150ms, timingFunction: "cubic-bezier(0.23, 1, 0.32, 1)" }
  slow: { duration: 250ms, timingFunction: "cubic-bezier(0.23, 1, 0.32, 1)" }
# shadcn's names, kept working so `shadcn add` output still renders. The validator flags them:
# rename to the role on the right when a component comes in.
deprecated:
  background: surface-page
  foreground: content-primary
  card: surface-raised
  card-foreground: content-primary
  popover: surface-raised
  popover-foreground: content-primary
  primary: accent-fill
  primary-foreground: content-on-accent
  secondary: fill-subtle
  secondary-foreground: content-primary
  muted: surface-sunken
  muted-foreground: content-secondary
  destructive: danger
  border: border-default
  input: border-strong
  ring: accent
---

# Teka

## Overview

Teka is personal software: one person's library of saved links, also shown as a portfolio piece. It should feel calm and quiet, like Are.na or Shiori: generous white space, gray text doing most of the work, and one cobalt accent kept for the thing you act on. Screens are for reading and saving, not dense data work.

Light and dark follow the system setting (`prefers-color-scheme`). Each role can point at a different primitive per mode, so components never use `dark:`.

## Colors

Primitives (`neutral.*`, `cobalt.*`, `red.*`) are scale names with no meaning. Components use roles only, as Tailwind classes such as `bg-surface-page` and `text-content-secondary`. Every content role passes 4.5:1 on every surface, in both modes.

- **surface-frame**: The app frame behind the main panel. Darker than `surface-page` in both modes, so the panel reads as raised. Same primitives as `surface-sunken`, but a different job: the frame holds the panel, sunken areas sit inside it.
  - Use: `<body>`, the top bar and the inset sidebar (see Layout).
- **surface-page**: The main panel, where the page content lives. Pages without the app shell (sign-in, sign-up) use it as their background.
  - Use: The main panel, full-page layouts outside the shell.
- **surface-raised**: Anything that sits above the page.
  - Use: Cards, popovers, dialogs, menus.
- **surface-sunken**: Areas set into the page.
  - Use: Input fields, wells, code blocks. For control fills and hovers use `fill-subtle`.
- **content-primary**: The main text.
  - Use: Body text, titles, link titles in the library.
- **content-secondary**: Supporting text that is still read.
  - Use: Descriptions, link hostnames, helper text.
- **content-tertiary**: Short labels and metadata. Closest to the 4.5:1 limit (4.53 on sunken, light mode).
  - Use: Field labels, timestamps, counts.
- **content-on-accent**: Text and icons on an `accent-fill`. White in both modes (5.66:1).
  - Use: The label of a primary Button.
- **border-default**: Quiet separation.
  - Use: Dividers, card edges, list separators.
- **border-strong**: Edges of controls. `content-primary` at 22% over whatever is behind it, so it is equally visible on every surface (1.65 to 1.99:1). Decorative contrast only: the label or placeholder carries the meaning.
  - Use: Outline Buttons, input outlines.
- **fill-subtle**: A quiet fill for controls. `content-primary` at 8%, so it lifts off every surface in both modes (1.16 to 1.24:1), unlike `surface-sunken`, which is darker than the page in dark mode.
  - Use: Secondary Button fill, hover on outline and ghost Buttons. Not for surfaces: it is translucent, so text contrast depends on what is behind it.
- **accent**: Cobalt as text and lines: #1E62CE in light, #4380E4 in dark. Lightness moves only 9 points (L 52 to 61) so it reads as one blue, while passing 4.5:1 on every surface (lowest 4.65 on dark raised).
  - Use: Links, accent text and icons, focus rings.
- **accent-fill**: The cobalt for filled shapes. The same #1E62CE in both modes, so the primary action looks identical in light and dark. Against the dark page it is 3.5:1, above the 3:1 a control needs.
  - Use: Primary Button fill, selected states. To show hover, darken it (the primary Button uses `brightness-95`). Lightening or lowering opacity drops the label under 4.5:1 in light mode.
- **danger**: Errors and destructive actions.
  - Use: Error messages, delete actions, invalid field outlines.

Deprecated: the shadcn names in `deprecated` (front matter) still work as aliases of the roles above. Rename them when a component comes in from `shadcn add`. shadcn's own `accent` (a light gray) is not an alias: in Teka, `accent` is cobalt. Replace shadcn's `bg-accent` (its hover and highlight fill) with `bg-fill-subtle`. shadcn's `secondary` is a control fill, so it maps to `fill-subtle`; `muted` is a background area, so it stays `surface-sunken`.

## Typography

One family, Geist (`font-sans`), loaded from `@fontsource-variable/geist`. Geist Mono (`font-mono`, from `@fontsource-variable/geist-mono`) is for code in articles only. Five sizes, as Tailwind's `text-*` classes:

- **xl** (28px): The page title, once per screen.
- **lg** (20px): Section headings.
- **base** (16px): Body text and link titles.
- **sm** (14px): Controls, helper text, secondary lines.
- **xs** (12px): Metadata and small labels.

## Layout

Tailwind's default spacing scale (`p-4`, `gap-2`, …). No project tokens: spacing is chosen per layout, not per role.

Signed-in pages share one app shell, on `surface-frame`:

- **Top bar** (48px): the logo and "Teka" on the left, the search trigger (opens the command menu, `/`) in the center, the primary "Save link" Button on the right. It is the one primary Button on every signed-in screen.
- **Inset sidebar** (232px): navigation, Folders, Tags, then Settings and the account at the bottom. Folders and Tags are alphabetical with a count; they scroll, and Settings and the account stay in view. No background or border of its own: shadcn's Sidebar with `variant="inset"`.
- **Main panel**: `surface-page`, `rounded-lg`, a `border-default` hairline and `shadow-raised`, with an 8px gap to the right and bottom edges. Lists, the reader and settings live inside it.

Focus mode hides the top bar and the sidebar. Sign-in and sign-up have no shell.

### Responsive

Two layouts, switched at Tailwind's `md` (768px), where shadcn's Sidebar turns into a sheet (`useIsMobile`), and one more step at `lg` (1024px), where the list and the reader fit side by side. Design every screen at 390px (phone) and 1440px (desktop) together, and check 768px (tablet).

| Region                                             | Phone (< 768)                                                  | Tablet (768–1023)                       | Desktop (≥ 1024)                                               |
| -------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------- | -------------------------------------------------------------- |
| Top bar                                            | 56px: menu button, logo, search icon, primary "+" icon Button  | 48px; the search trigger shrinks to fit | 48px; search trigger up to 440px                               |
| Sidebar                                            | Sheet from the left, 288px, over a scrim; closes on navigation | Inset, 232px                            | Inset, 232px                                                   |
| Main panel                                         | Full width, rounded top corners, no side gap                   | Inset panel                             | Inset panel                                                    |
| Home, Favorites, Archived, Notes, folders and tags | The list, full width                                           | The list, full width                    | List column (380px) and a "Select a link" pane                 |
| Reader (`/links/$linkId`, nested in Home)          | Replaces the list; back arrow                                  | Replaces the list; close                | Beside the list; notes and details panel on the right (toggle) |
| Notes and details                                  | Bottom sheet                                                   | Bottom sheet                            | Side panel in the reader                                       |
| Save link                                          | Bottom sheet above the keyboard                                | Popover from the top bar                | Popover from the top bar                                       |
| Search                                             | `SearchMenu`, pinned to the top                                | `SearchMenu` dialog                     | `SearchMenu` dialog                                            |

- **Touch targets:** on phone, icon Buttons are at least 36px (`size="icon-lg"`, or `size="icon-touch"` in a toolbar that also shows on wider screens) with 4px between them; list rows are tappable over their full width.
- **Phone reader:** an open link hides the top bar; the reader's toolbar, with its back arrow, takes its place.
- **Nothing only on hover or keyboard:** each shortcut (`j`/`k`, `/`, `Esc`, `⇧F`, `f`, `e`, `r`) has a visible control: previous and next, search, close or back, focus, favorite, archive, edit title. A list row's Buttons (favorite, archive, edit title, delete) show on hover or keyboard focus; on phones and touch screens (`md:pointer-fine:` is off) a `…` menu that is always there takes their place. A note's `…` menu works the same way.
- **Breakpoints in CSS:** use `md:` and `lg:` classes. Use `useIsMobile` only where a different component renders (bottom sheet instead of popover).
- **Keys while writing:** in a note, `⌘Enter` saves and `Esc` cancels; both have a Button. The page's shortcuts wait.
- **Pickers:** choosing or creating a folder or tag is one `NamePicker`: in a popover from `md`, and in place of the sheet's content where there is a sheet, with a back arrow. There it opens without the keyboard, so the list shows first.
- **Search:** folders and tags first, because they are there at once and nothing jumps when the links and notes arrive. Matches are marked with weight and `content-primary`, not `accent`. On phones the field is 44px high with a close Button, and the key hints are left out.
- **Names:** a `NameField` in place, saved with Enter or by clicking away; `Esc` cancels. On phones both have a Button.
- **A link's title:** a `TitleField` in the reader, in place of the title and in its size, saved with Enter or by clicking away; `Esc` cancels, and on phones both have a Button. Empty goes back to the page's own title. It shows at once; if saving fails the old one comes back, with "Try again" in the toast. "Edit title" on a row opens the link first.
- **Reader toolbar on phones:** edit title and delete move into a `…` menu, because the Buttons don't all fit.
- **Deleting:** what Undo can bring back (a note) goes at once, with a toast. What it can't (a link, a folder, a tag) asks first, with a `ConfirmDialog` that says what happens to the rest.
- **Settings:** one column, at most 640px wide, with `SettingsRow`s. The shortcuts list and every tooltip come from `lib/shortcuts.ts`; the list is hidden on phones, which have no keyboard.
- **Deleting the account** also asks for the password, in the `ConfirmDialog`.
- **Open links in the reader, off:** a row and a search result open the original site, and the row gets "Open in reader", as a Button on hover or in the `…` menu.
- **Paging:** long lists end with a "Load more" Button, not infinite scroll.

## Elevation & Depth

Depth comes mostly from surfaces and borders. Shadows are light, and only for things above the page.

The primary Button is the one textured element, so the main action stands out on a quiet screen: a gradient from `accent-fill` 8% lighter at the top, a 1px edge 8% darker, a soft white inner glow and a 2px lift. Its label stays at 4.78:1 or more. Do not add gradients, glows or inner highlights anywhere else; other controls stay flat.

- **shadow-raised**: Cards that lift slightly off the page, and the main panel off the frame.
- **shadow-overlay**: Popovers, menus and dialogs.

## Shapes

Small radii, to keep it calm.

- **rounded-sm** (4px): Small controls, tags.
- **rounded-md** (6px): Inputs, small buttons.
- **rounded-lg** (10px): Buttons, cards, dialogs.

## Motion & Micro-interaction

One strong ease-out curve. `transition` alone uses `fast`.

- **fast** (150ms, `duration-fast ease-fast`): Hover, press, focus.
- **slow** (250ms, `duration-slow ease-slow`): Opening and closing popovers and dialogs.

## Components

Reusable components live in `apps/web/src/components/ui`, and nowhere else. Each has a `*.meta.ts` next to it (shape: `apps/web/src/lib/component-meta.ts`) with when not to use it, its limits and the canonical call. Read it before using the component.

- **Button** → `@apps/web/src/components/ui/button.meta.ts`: actions and form submits. Variants `default` (cobalt, one per file), `outline`, `secondary`, `ghost`, `destructive`. No link variant: navigation is a `<Link>`.
