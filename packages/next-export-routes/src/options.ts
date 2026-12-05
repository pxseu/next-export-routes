import type { ExportRoutesOptions, ResolvedOptions } from "./types";

export const DEFAULT_OPTIONS: ResolvedOptions = {
	immutableAssets: true,
	force: false,
	onUnsupported: "warn",
};

// the adapter is imported separately from next.config (possibly as cjs vs esm),
// so module state isn't shared
const OPTIONS_KEY = Symbol.for("next-export-routes.options");

const store = globalThis as typeof globalThis & {
	[OPTIONS_KEY]?: ResolvedOptions;
};

export function setOptions(options: ExportRoutesOptions = {}): ResolvedOptions {
	const defined = Object.entries(options).filter(([, value]) => value !== undefined);
	const resolved: ResolvedOptions = { ...DEFAULT_OPTIONS, ...Object.fromEntries(defined) };

	store[OPTIONS_KEY] = resolved;

	return resolved;
}

export function getOptions(): ResolvedOptions {
	return store[OPTIONS_KEY] ?? DEFAULT_OPTIONS;
}
