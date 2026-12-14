// Checks the UI code against the design system: DESIGN.md (tokens) and every `*.meta.ts` next to a
// reusable component (rules). It holds no tokens or rules of its own, so a new token or limit never
// means editing this file. It also runs Oxlint, so one command gives lint and design-system errors.
//
//   pnpm ds:validate                     the whole codebase (CI runs this)
//   pnpm ds:validate --file <path>       one edited file (the pi and Amp hooks)
//   node scripts/ds-validate.ts --hook   one edited file, path from Claude Code's hook JSON on stdin
//   pnpm ds:validate --write-baseline    record every current finding as the migration backlog
//
// Findings already in `ds-baseline.json` (keyed by file, rule and source text, never by line) pass.
// A local run lowers the baseline as old findings get fixed; CI fails when it is out of date.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import type { ComponentMeta } from "../apps/web/src/lib/component-meta.ts";
import { designPath, generateTheme, readDesign, themePath, type Design } from "./ds-theme.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const baselinePath = path.join(root, "ds-baseline.json");
/** Where UI code lives. Everything under it is checked, except tests and generated files. */
const uiRoots = ["apps/web/src"];
/** Class-merging functions whose arguments hold classes, as in @shadcn/lint's built-ins. */
const classFunctions = new Set([
	"cn",
	"cx",
	"clsx",
	"cva",
	"tv",
	"twMerge",
	"twJoin",
	"classNames"
]);

type Finding = {
	readonly file: string;
	readonly line: number;
	readonly rule: string;
	readonly message: string;
	/** The offending source text, used as the baseline key. */
	readonly text: string;
	/** Lint errors and a stale theme are never baselined. */
	readonly baselinable: boolean;
};
type Baseline = Record<string, Record<string, Record<string, number>>>;

const rel = (file: string) =>
	path.relative(root, path.resolve(root, file)).split(path.sep).join("/");

// ---------------------------------------------------------------------------------------------
// The system: DESIGN.md and the component metadata

type Component = {
	readonly meta: ComponentMeta;
	/** The component's own file, where its raw elements are allowed. */
	readonly file: string;
	/** Variant props and their values, read from the component's `cva` call. */
	readonly variants: Record<string, ReadonlyArray<string>>;
	readonly defaults: Record<string, string>;
};

function componentsDir(): string {
	const section = /## Components\n([\s\S]*?)(\n## |$)/.exec(readFileSync(designPath, "utf8"));
	const dir = section && /`([^`@]+)`/.exec(section[1]!)?.[1];
	if (!dir) throw new Error("DESIGN.md's Components section names no component folder");
	return dir.replace(/\/$/, "");
}

async function loadComponents(): Promise<ReadonlyArray<Component>> {
	const dir = path.join(root, componentsDir());
	const out: Array<Component> = [];
	for (const name of readdirSync(dir)
		.filter((n) => n.endsWith(".meta.ts"))
		.toSorted()) {
		const module = (await import(pathToFileURL(path.join(dir, name)).href)) as Record<
			string,
			unknown
		>;
		const file = path.join(dir, name.replace(/\.meta\.ts$/, ".tsx"));
		const { variants, defaults } = existsSync(file)
			? readVariants(file)
			: { variants: {}, defaults: {} };
		for (const value of Object.values(module)) {
			if (typeof value === "object" && value !== null && "component" in value) {
				out.push({ meta: value as ComponentMeta, file: rel(file), variants, defaults });
			}
		}
	}
	return out;
}

const keys = (node: ts.Node | undefined) =>
	node && ts.isObjectLiteralExpression(node)
		? node.properties
				.filter(ts.isPropertyAssignment)
				.map((p) => ({ name: propName(p.name), value: p.initializer }))
		: [];

function readVariants(file: string) {
	const sf = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
	const variants: Record<string, Array<string>> = {};
	const defaults: Record<string, string> = {};
	const visit = (node: ts.Node) => {
		if (ts.isCallExpression(node) && node.expression.getText(sf) === "cva") {
			for (const { name, value } of keys(node.arguments[1])) {
				if (name === "variants")
					for (const v of keys(value)) variants[v.name] = keys(v.value).map((k) => k.name);
				if (name === "defaultVariants") {
					for (const d of keys(value))
						if (ts.isStringLiteral(d.value)) defaults[d.name] = d.value.text;
				}
			}
		}
		ts.forEachChild(node, visit);
	};
	visit(sf);
	return { variants, defaults };
}

const propName = (name: ts.PropertyName) =>
	ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : name.getText();

// Colors in OKLCH, to compare raw colors with roles using the merge threshold from DESIGN.md's setup.
type Oklch = readonly [l: number, c: number, h: number];

function parseColor(value: string): Oklch | null {
	const v = value.trim().toLowerCase();
	const oklch = /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)/.exec(v);
	if (oklch) return [Number(oklch[1]) / (oklch[2] ? 100 : 1), Number(oklch[3]), Number(oklch[4])];
	let rgb: Array<number> | null = null;
	const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(v);
	if (hex) {
		const h = hex[1]!.length <= 4 ? [...hex[1]!].map((c) => c + c).join("") : hex[1]!;
		rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
	}
	const fn = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(v);
	if (fn) rgb = [fn[1], fn[2], fn[3]].map(Number);
	if (rgb === null) return null;
	const [r, g, b] = rgb.map((c) => {
		const s = c / 255;
		return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	}) as [number, number, number];
	const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
	const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
	const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
	const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
	const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
	const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
	return [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
}

function near(a: Oklch, b: Oklch): boolean {
	if (Math.abs(a[0] - b[0]) > 0.02 || Math.abs(a[1] - b[1]) > 0.02) return false;
	if (a[1] < 0.02 && b[1] < 0.02) return true;
	const dh = Math.abs(a[2] - b[2]) % 360;
	return Math.min(dh, 360 - dh) <= 10;
}

type System = {
	readonly design: Design;
	readonly components: ReadonlyArray<Component>;
	readonly roleColors: ReadonlyArray<{ readonly role: string; readonly color: Oklch }>;
};

function roleColors(design: Design) {
	const primitive = (ref: string) => {
		const segments = /^\{colors\.(.+)\}$/.exec(ref)?.[1]?.split(".") ?? [];
		let node: unknown = design.colors;
		for (const key of segments) node = (node as Record<string, unknown> | undefined)?.[key];
		return typeof node === "string" ? node : null;
	};
	const out: Array<{ role: string; color: Oklch }> = [];
	for (const mode of [design.colors.light, design.colors.dark]) {
		for (const [role, ref] of Object.entries(mode)) {
			const value = primitive(ref);
			const color = value && parseColor(value);
			if (color) out.push({ role, color });
		}
	}
	return out;
}

// ---------------------------------------------------------------------------------------------
// Checks

/** `hover:!bg-primary/50` → `bg-primary`. */
function utility(token: string): string {
	let depth = 0;
	let start = 0;
	for (let i = 0; i < token.length; i++) {
		if (token[i] === "[") depth++;
		else if (token[i] === "]") depth--;
		else if (token[i] === ":" && depth === 0) start = i + 1;
	}
	let u = token.slice(start).replace(/^!|!$/g, "").replace(/^-/, "");
	const slash = u.lastIndexOf("/");
	if (slash > u.lastIndexOf("]")) u = u.slice(0, slash);
	return u;
}

const colorPrefixes = [
	"bg",
	"text",
	"border",
	"border-x",
	"border-y",
	"border-t",
	"border-r",
	"border-b",
	"border-l",
	"border-s",
	"border-e",
	"divide",
	"outline",
	"ring",
	"ring-offset",
	"inset-ring",
	"fill",
	"stroke",
	"from",
	"via",
	"to",
	"decoration",
	"placeholder",
	"caret",
	"accent",
	"shadow",
	"inset-shadow"
];
/** Tailwind's default scale names, which DESIGN.md's `--*: initial` removes unless it declares them. */
const tailwindScales = {
	text: ["xs", "sm", "base", "lg", "xl", "2xl", "3xl", "4xl", "5xl", "6xl", "7xl", "8xl", "9xl"],
	rounded: ["xs", "sm", "md", "lg", "xl", "2xl", "3xl", "4xl"],
	shadow: ["2xs", "xs", "sm", "md", "lg", "xl", "2xl"],
	font: ["sans", "serif", "mono"]
};

function checkClass(system: System, token: string): Array<{ rule: string; message: string }> {
	const { design } = system;
	const u = utility(token);
	const out: Array<{ rule: string; message: string }> = [];
	for (const prefix of colorPrefixes) {
		const name = u.startsWith(`${prefix}-`) ? u.slice(prefix.length + 1) : null;
		const role = name === null ? undefined : design.deprecated[name];
		if (role !== undefined) {
			out.push({
				rule: "deprecated-token",
				message: `"${token}" uses ${name}, a deprecated shadcn name. Use ${token.replace(`${prefix}-${name}`, `${prefix}-${role}`)} (DESIGN.md: ${role}).`
			});
		}
	}
	for (const name of [...u.matchAll(/var\(--([a-z0-9-]+)\)/g)].map((m) => m[1]!)) {
		const role = design.deprecated[name];
		if (role !== undefined) {
			out.push({
				rule: "deprecated-token",
				message: `"${token}" uses var(--${name}), a deprecated shadcn name. Use var(--${role}).`
			});
		}
	}
	const scale = (kind: string, name: string, declared: ReadonlyArray<string>, use: string) => {
		out.push({
			rule: "unknown-token",
			message: `"${token}": ${kind} ${name} is not in DESIGN.md, so it generates no CSS. Use ${declared.map((d) => use.replace("*", d)).join(", ")}.`
		});
	};
	const text = /^text-(.+)$/.exec(u)?.[1];
	const sizes = Object.keys(design.typography);
	if (text && tailwindScales.text.includes(text) && !sizes.includes(text))
		scale("text size", text, sizes, "text-*");
	const radius = /^rounded(?:-(?:t|r|b|l|s|e|tl|tr|br|bl|ss|se|es|ee))?-(.+)$/.exec(u)?.[1];
	const radii = Object.keys(design.rounded);
	if (radius && tailwindScales.rounded.includes(radius) && !radii.includes(radius))
		scale("radius", radius, radii, "rounded-*");
	const shadow = /^shadow-(.+)$/.exec(u)?.[1];
	const shadows = Object.keys(design.shadows);
	if (shadow && tailwindScales.shadow.includes(shadow) && !shadows.includes(shadow))
		scale("shadow", shadow, shadows, "shadow-*");
	const font = /^font-(.+)$/.exec(u)?.[1];
	const fonts = Object.keys(design.fonts);
	if (font && tailwindScales.font.includes(font) && !fonts.includes(font))
		scale("font", font, fonts, "font-*");
	const motion = Object.keys(design.motion);
	if (/^duration-\d+$/.test(u)) scale("duration", u.slice(9), motion, "duration-*");
	if (/^ease-(in|out|in-out)$/.test(u)) scale("easing", u.slice(5), motion, "ease-*");
	return out;
}

function checkRawColor(system: System, value: string): string | null {
	const color = parseColor(value);
	if (color === null) return null;
	const matches = [
		...new Set(system.roleColors.filter((r) => near(r.color, color)).map((r) => r.role))
	];
	if (matches.length === 1)
		return `${value} matches ${matches[0]}: use the ${matches[0]} role (bg-${matches[0]}, text-${matches[0]}, …).`;
	if (matches.length > 1)
		return `${value} is close to ${matches.join(", ")}. Choose the role by its job (DESIGN.md, Colors).`;
	return `${value} is a raw color, and no role is close. Use a role from DESIGN.md, or add one there.`;
}

const isColorLiteral = (s: string) =>
	/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s) ||
	/^(rgba?|hsla?|oklch|oklab|lab|lch)\(/i.test(s);

const literal = (attr: ts.JsxAttribute | undefined): string | null | undefined => {
	if (attr === undefined) return undefined;
	const init = attr.initializer;
	if (init && ts.isStringLiteral(init)) return init.text;
	if (init && ts.isJsxExpression(init) && init.expression && ts.isStringLiteral(init.expression))
		return init.expression.text;
	return null;
};

function checkTsx(system: System, file: string, source: string): Array<Finding> {
	const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
	const out: Array<Finding> = [];
	const lineOf = (node: ts.Node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
	const add = (node: ts.Node, rule: string, message: string, text: string) =>
		out.push({ file, line: lineOf(node), rule, message, text, baselinable: true });

	// Local names of components imported from the component folder.
	const imported = new Map<string, Component>();
	for (const statement of sf.statements) {
		if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier))
			continue;
		if (!statement.moduleSpecifier.text.includes("components/ui/")) continue;
		const bindings = statement.importClause?.namedBindings;
		if (!bindings || !ts.isNamedImports(bindings)) continue;
		for (const el of bindings.elements) {
			const component = system.components.find(
				(c) => c.meta.component === (el.propertyName ?? el.name).text
			);
			if (component) imported.set(el.name.text, component);
		}
	}

	const perView = new Map<Component, Array<ts.Node>>();
	const visit = (node: ts.Node, inClass: boolean) => {
		if (ts.isJsxAttribute(node) && ["className", "class"].includes(node.name.getText(sf))) {
			if (node.initializer) visit(node.initializer, true);
			return;
		}
		if (ts.isCallExpression(node) && classFunctions.has(node.expression.getText(sf))) {
			for (const arg of node.arguments) visit(arg, true);
			return;
		}
		if (
			ts.isStringLiteral(node) ||
			ts.isNoSubstitutionTemplateLiteral(node) ||
			ts.isTemplateHead(node) ||
			ts.isTemplateMiddle(node) ||
			ts.isTemplateTail(node)
		) {
			const value = node.text;
			if (inClass) {
				for (const token of value.split(/\s+/).filter(Boolean)) {
					for (const f of checkClass(system, token)) add(node, f.rule, f.message, token);
				}
			} else if (isColorLiteral(value.trim())) {
				add(node, "raw-color", checkRawColor(system, value.trim())!, value.trim());
			}
		}
		if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
			const opening = ts.isJsxElement(node) ? node.openingElement : node;
			const tag = opening.tagName.getText(sf);
			for (const c of system.components) {
				if (c.file !== file && c.meta.replaces?.includes(tag)) {
					const avoid = c.meta.whenNotToUse
						.map((w) => ` Not for ${w.when.toLowerCase()}: use ${w.instead}.`)
						.join("");
					add(
						opening,
						"raw-element",
						`<${tag}> at a call site: use <${c.meta.component}> from ${c.file}, e.g. ${c.meta.example}.${avoid}`,
						`<${tag}>`
					);
				}
			}
			const component = imported.get(tag);
			if (component) checkComponentUse(component, node, opening);
		}
		ts.forEachChild(node, (child) => visit(child, inClass));
	};

	const checkComponentUse = (
		c: Component,
		node: ts.JsxElement | ts.JsxSelfClosingElement,
		opening: ts.JsxOpeningLikeElement
	) => {
		const name = c.meta.component;
		const attrs = new Map<string, ts.JsxAttribute>();
		for (const p of opening.attributes.properties)
			if (ts.isJsxAttribute(p)) attrs.set(p.name.getText(sf), p);

		const maxLabel = c.meta.limits?.maxLabelChars;
		if (maxLabel !== undefined && ts.isJsxElement(node)) {
			const labels: Array<[ts.Node, string]> = [];
			const strings = (e: ts.Expression | undefined, at: ts.Node) => {
				if (!e) return;
				if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e))
					labels.push([at, e.text]);
				else if (ts.isConditionalExpression(e))
					[e.whenTrue, e.whenFalse].forEach((b) => strings(b, at));
				else if (ts.isParenthesizedExpression(e)) strings(e.expression, at);
			};
			for (const child of node.children) {
				if (ts.isJsxText(child)) labels.push([child, child.text.replace(/\s+/g, " ").trim()]);
				else if (ts.isJsxExpression(child)) strings(child.expression, child);
			}
			for (const [at, label] of labels) {
				if (label.length > maxLabel) {
					add(
						at,
						"label-too-long",
						`<${name}> label "${label}" is ${label.length} characters. Shorten it to ${maxLabel} or fewer.`,
						label
					);
				}
			}
		}

		const perViewLimit = c.meta.limits?.maxPerView;
		if (perViewLimit) {
			const value = literal(attrs.get(perViewLimit.prop));
			const effective = value === undefined ? c.defaults[perViewLimit.prop] : value;
			if (effective === perViewLimit.value) perView.set(c, [...(perView.get(c) ?? []), opening]);
		}

		const styleAttr = attrs.get("style");
		const style =
			styleAttr?.initializer && ts.isJsxExpression(styleAttr.initializer)
				? styleAttr.initializer.expression
				: undefined;
		if (c.meta.allowedStyles && style && ts.isObjectLiteralExpression(style)) {
			for (const p of style.properties) {
				const key = p.name ? propName(p.name) : null;
				if (key !== null && !c.meta.allowedStyles.includes(key)) {
					add(
						p,
						"disallowed-style",
						`style.${key} is not allowed on <${name}>: it accepts ${c.meta.allowedStyles.join(", ")}. Use its variant and size props for its look.`,
						key
					);
				}
			}
		}

		const classAttr = literal(attrs.get("className"));
		if (c.meta.allowedClasses && classAttr) {
			const allowed = c.meta.allowedClasses.map(
				(g) => new RegExp(`^${g.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`)
			);
			for (const token of classAttr.split(/\s+/).filter(Boolean)) {
				if (!allowed.some((r) => r.test(utility(token)))) {
					add(
						attrs.get("className")!,
						"disallowed-class",
						`"${token}" is not allowed on <${name}>: it accepts ${c.meta.allowedClasses.join(", ")}.`,
						token
					);
				}
			}
		}
	};

	visit(sf, false);

	for (const [c, uses] of perView) {
		const limit = c.meta.limits!.maxPerView!;
		const others = (c.variants[limit.prop] ?? []).filter((v) => v !== limit.value);
		for (const use of uses.slice(limit.max)) {
			add(
				use,
				"max-per-view",
				`More than ${limit.max} <${c.meta.component} ${limit.prop}="${limit.value}"> in this file (${uses.length}). Keep ${limit.max}${others.length ? `; use ${limit.prop}=${others.map((o) => `"${o}"`).join(", ")} for the others` : ""}.`,
				`<${c.meta.component} ${limit.prop}="${limit.value}">`
			);
		}
	}
	return out;
}

function checkCss(system: System, file: string, source: string): Array<Finding> {
	const out: Array<Finding> = [];
	source.split("\n").forEach((raw, i) => {
		const line = raw.replace(/\/\*.*?\*\//g, "");
		const add = (rule: string, message: string, text: string) =>
			out.push({ file, line: i + 1, rule, message, text, baselinable: true });
		const apply = /@apply\s+([^;]+)/.exec(line)?.[1];
		const tokens = apply ? apply.split(/\s+/).filter(Boolean) : [];
		for (const token of tokens)
			for (const f of checkClass(system, token)) add(f.rule, f.message, token);
		if (!apply)
			for (const f of checkClass(system, line.trim()))
				if (f.message.includes("var(--")) add(f.rule, f.message, line.trim());
		for (const m of line.matchAll(
			/#[0-9a-fA-F]{3,8}\b|(?:rgba?|hsla?|oklch|oklab|lab|lch)\([^)]*\)/g
		)) {
			if (isColorLiteral(m[0])) add("raw-color", checkRawColor(system, m[0])!, m[0]);
		}
	});
	return out;
}

function checkTheme(design: Design): Array<Finding> {
	let expected: string;
	try {
		expected = generateTheme(design);
	} catch (error) {
		return [
			{
				file: "DESIGN.md",
				line: 1,
				rule: "theme",
				message: String(error),
				text: "",
				baselinable: false
			}
		];
	}
	const actual = existsSync(themePath) ? readFileSync(themePath, "utf8") : "";
	return actual === expected
		? []
		: [
				{
					file: rel(themePath),
					line: 1,
					rule: "theme-out-of-date",
					message:
						"This file differs from what DESIGN.md generates. Run `pnpm ds:theme`; never edit it by hand.",
					text: "",
					baselinable: false
				}
			];
}

/** Oxlint errors, including the @shadcn/lint rules. Warnings keep their current behavior: they never fail. */
function lint(targets: ReadonlyArray<string>): Array<Finding> {
	const bin = path.join(root, "node_modules/.bin/oxlint");
	const result = spawnSync(bin, ["--format", "json", ...targets], {
		cwd: root,
		encoding: "utf8",
		maxBuffer: 64 * 1024 * 1024
	});
	type Diagnostic = {
		message: string;
		code: string;
		severity: string;
		help?: string;
		filename: string;
		labels: Array<{ span: { line: number } }>;
	};
	let report: { diagnostics: Array<Diagnostic> };
	try {
		report = JSON.parse(result.stdout);
	} catch {
		return [
			{
				file: ".oxlintrc.json",
				line: 1,
				rule: "lint-failed",
				message: `Oxlint did not run: ${result.error ?? result.stderr.trim()}`,
				text: "",
				baselinable: false
			}
		];
	}
	return report.diagnostics
		.filter((d) => d.severity === "error")
		.map((d) => ({
			file: rel(d.filename),
			line: d.labels[0]?.span.line ?? 1,
			rule: d.code,
			message: d.help && !d.message.includes(d.help) ? `${d.message} ${d.help}` : d.message,
			text: d.message,
			baselinable: false
		}));
}

// ---------------------------------------------------------------------------------------------
// Running

function uiFiles(): Array<string> {
	const out: Array<string> = [];
	for (const dir of uiRoots) {
		for (const entry of readdirSync(path.join(root, dir), {
			recursive: true,
			withFileTypes: true
		})) {
			if (entry.isFile()) {
				const file = rel(path.join(entry.parentPath, entry.name));
				if (isUiFile(file)) out.push(file);
			}
		}
	}
	return out.toSorted();
}

function isUiFile(file: string): boolean {
	return (
		uiRoots.some((dir) => file.startsWith(`${dir}/`)) &&
		/\.(tsx|ts|css)$/.test(file) &&
		!/\.(test|gen|meta)\.[a-z]+$/.test(file) &&
		!file.includes("/node_modules/")
	);
}

function checkFile(system: System, file: string): Array<Finding> {
	const source = readFileSync(path.join(root, file), "utf8");
	return file.endsWith(".css") ? checkCss(system, file, source) : checkTsx(system, file, source);
}

function readBaseline(): Baseline {
	return existsSync(baselinePath)
		? (JSON.parse(readFileSync(baselinePath, "utf8")) as Baseline)
		: {};
}

function writeBaseline(baseline: Baseline) {
	const sorted = (o: Record<string, unknown>): Record<string, unknown> =>
		Object.fromEntries(
			Object.keys(o)
				.toSorted()
				.map((k) => [k, typeof o[k] === "object" ? sorted(o[k] as Record<string, unknown>) : o[k]])
		);
	writeFileSync(baselinePath, `${JSON.stringify(sorted(baseline), null, "\t")}\n`);
}

function count(findings: ReadonlyArray<Finding>): Baseline {
	const out: Baseline = {};
	for (const f of findings.filter((finding) => finding.baselinable)) {
		const byRule = (out[f.file] ??= {});
		const byText = (byRule[f.rule] ??= {});
		byText[f.text] = (byText[f.text] ?? 0) + 1;
	}
	return out;
}

/** Findings beyond the baselined count for their file, rule and text. */
function newFindings(findings: ReadonlyArray<Finding>, baseline: Baseline): Array<Finding> {
	const seen = new Map<string, number>();
	return findings.filter((f) => {
		if (!f.baselinable) return true;
		const key = JSON.stringify([f.file, f.rule, f.text]);
		const n = (seen.get(key) ?? 0) + 1;
		seen.set(key, n);
		return n > (baseline[f.file]?.[f.rule]?.[f.text] ?? 0);
	});
}

/**
 * One diagnostic per mistake. Where @shadcn/lint and this validator report the same token on the
 * same line, keep this validator's, which names the DESIGN.md role to use.
 */
function dedupe(findings: ReadonlyArray<Finding>): Array<Finding> {
	const ours = findings.filter((f) => !f.rule.startsWith("shadcn("));
	return findings.filter(
		(f) =>
			!f.rule.startsWith("shadcn(") ||
			!ours.some(
				(o) =>
					o.file === f.file &&
					o.line === f.line &&
					o.text !== "" &&
					f.message.includes(`"${o.text}"`)
			)
	);
}

async function hookTarget(args: ReadonlyArray<string>): Promise<string | null> {
	const flag = args.indexOf("--file");
	if (flag !== -1) return args[flag + 1] ?? null;
	let input = "";
	for await (const chunk of process.stdin) input += chunk;
	const event = JSON.parse(input || "{}") as { tool_input?: { file_path?: string; path?: string } };
	return event.tool_input?.file_path ?? event.tool_input?.path ?? null;
}

const print = (findings: ReadonlyArray<Finding>, stream: NodeJS.WriteStream) => {
	for (const f of findings.toSorted((a, b) => a.file.localeCompare(b.file) || a.line - b.line)) {
		stream.write(`${f.file}:${f.line} ${f.rule} ${f.message}\n`);
	}
};

async function main() {
	const args = process.argv.slice(2);
	const single = args.includes("--hook") || args.includes("--file");
	const ci = args.includes("--ci") || process.env.CI === "true";
	const design = readDesign();

	if (single) {
		const target = await hookTarget(args);
		if (target === null) return;
		const file = rel(target);
		if (file === "DESIGN.md" || file === rel(themePath)) {
			const theme = checkTheme(design);
			print(theme, process.stderr);
			process.exitCode = theme.length ? 2 : 0;
			return;
		}
		if (!isUiFile(file) || !existsSync(path.join(root, file))) return;
		const system = { design, components: await loadComponents(), roleColors: roleColors(design) };
		const baseline = readBaseline();
		const findings = dedupe([...checkFile(system, file), ...lint([file])]);
		const fresh = newFindings(findings, baseline);
		if (fresh.length) {
			process.stderr.write(
				`Design system: ${fresh.length} new error(s) in ${file}. Fix them before moving on.\n`
			);
			print(fresh, process.stderr);
			process.exitCode = 2;
			return;
		}
		// This file is clean apart from its baselined findings: lower its entries to what is left.
		const present = count(findings)[file];
		if (baseline[file] && JSON.stringify(present) !== JSON.stringify(baseline[file])) {
			if (present) baseline[file] = present;
			else delete baseline[file];
			writeBaseline(baseline);
		}
		return;
	}

	const system = { design, components: await loadComponents(), roleColors: roleColors(design) };
	const findings = dedupe([
		...uiFiles().flatMap((f) => checkFile(system, f)),
		...checkTheme(design),
		...lint([])
	]);
	const present = count(findings);

	if (args.includes("--write-baseline")) {
		writeBaseline(present);
		const fixedNow = findings.filter((f) => !f.baselinable);
		const total = Object.values(present)
			.flatMap((r) => Object.values(r).flatMap((t) => Object.values(t)))
			.reduce((a, b) => a + b, 0);
		process.stdout.write(`Wrote ${rel(baselinePath)}: ${total} finding(s).\n`);
		if (fixedNow.length) {
			process.stdout.write("These are never baselined; fix them:\n");
			print(fixedNow, process.stdout);
			process.exitCode = 1;
		}
		return;
	}

	const baseline = readBaseline();
	const fresh = newFindings(findings, baseline);
	if (fresh.length) {
		print(fresh, process.stdout);
		process.stdout.write(`\n${fresh.length} new design-system or lint error(s).\n`);
		process.exitCode = 1;
		return;
	}
	if (JSON.stringify(present) !== JSON.stringify(baseline)) {
		if (ci) {
			process.stdout.write(
				`${rel(baselinePath)} lists findings that are fixed. Run \`pnpm ds:validate\` locally and commit the smaller baseline.\n`
			);
			process.exitCode = 1;
			return;
		}
		writeBaseline(present);
		process.stdout.write(
			`Lowered ${rel(baselinePath)}: fixed findings were removed. Commit it with the fix.\n`
		);
	}
	process.stdout.write("Design system: no new errors.\n");
}

if (import.meta.main) await main();
