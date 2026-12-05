import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";
import { setOptions } from "./options";
import type { ExportRoutesOptions } from "./types";

export type { ExportRoutesOptions } from "./types";

const adapterPath = fileURLToPath(new URL("./adapter.js", import.meta.url));

type NextConfigFunction = (phase: string, ctx: { defaultConfig: NextConfig }) => NextConfig | Promise<NextConfig>;

function apply(config: NextConfig, options: ExportRoutesOptions): NextConfig {
	if (config.output !== "export") return config;

	// next falls back to NEXT_ADAPTER_PATH, which some hosts set
	const existing = config.adapterPath ?? process.env.NEXT_ADAPTER_PATH;

	if (existing && existing !== adapterPath) {
		throw new Error(
			`[next-export-routes] an adapter is already set (${existing}). ` +
				"Next.js supports a single adapter, so next-export-routes cannot be added.",
		);
	}

	// registered once the export config is known, so a non-export wrapper
	// elsewhere can't reset them
	setOptions(options);

	return { ...config, adapterPath };
}

/**
 * Wraps a Next.js config so `output: "export"` builds also write the
 * `headers()`, `redirects()` and `rewrites()` rules into the export directory as
 * `_headers` and `_redirects` files.
 *
 * @example
 * ```ts
 * import { withExportRoutes } from "next-export-routes";
 *
 * export default withExportRoutes({
 * 	output: "export",
 * 	async headers() {
 * 		return [{ source: "/:path*", headers: [{ key: "X-Frame-Options", value: "DENY" }] }];
 * 	},
 * });
 * ```
 */
export function withExportRoutes(config: NextConfig, options?: ExportRoutesOptions): NextConfig;
export function withExportRoutes(config: NextConfigFunction, options?: ExportRoutesOptions): NextConfigFunction;
export function withExportRoutes(
	config: NextConfig | NextConfigFunction,
	options: ExportRoutesOptions = {},
): NextConfig | NextConfigFunction {
	if (typeof config === "function") {
		return async (phase, ctx) => apply(await config(phase, ctx), options);
	}

	return apply(config, options);
}
