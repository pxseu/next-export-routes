import { readFile } from "node:fs/promises";
import path from "node:path";

// the adapter api gives us destinations compiled to regex replacements ($1),
// the manifest still has the original :param syntax

export interface BaseRoute {
	source: string;
	has?: unknown[];
	missing?: unknown[];
	/** rules next adds itself, like the trailing slash redirect */
	internal?: boolean;
}

export interface HeaderRoute extends BaseRoute {
	headers: Array<{ key: string; value: string }>;
}

export interface RedirectRoute extends BaseRoute {
	destination: string;
	statusCode: number;
}

export interface RewriteRoute extends BaseRoute {
	destination: string;
}

export interface Rewrites {
	beforeFiles: RewriteRoute[];
	afterFiles: RewriteRoute[];
	fallback: RewriteRoute[];
}

export interface RoutesManifest {
	headers: HeaderRoute[];
	redirects: RedirectRoute[];
	rewrites: Rewrites;
}

export async function readRoutesManifest(distDir: string): Promise<RoutesManifest> {
	const manifest = JSON.parse(await readFile(path.join(distDir, "routes-manifest.json"), "utf8"));

	return {
		headers: manifest.headers ?? [],
		redirects: manifest.redirects ?? [],
		rewrites: { beforeFiles: [], afterFiles: [], fallback: [], ...manifest.rewrites },
	};
}
