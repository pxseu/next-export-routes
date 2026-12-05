import type { BaseRoute, RedirectRoute, RewriteRoute, RoutesManifest } from "./manifest";
import { patternMatches, toDestination, toPathPattern, withEmptySplat } from "./patterns";
import type { Collected, HeaderRule, RedirectRule, UnsupportedRule } from "./types";

const CONDITIONS_REASON = "has/missing conditions are not supported";
const SOURCE_REASON = "the source pattern cannot be expressed";
const DESTINATION_REASON = "the destination pattern cannot be expressed";
const HEADER_PARAM_REASON = "parameters in header names or values are not supported";
const NEXT_ASSETS_NOTE =
	"also matches /_next/static/*, which Next.js leaves out of redirects and rewrites but hosts don't";

function hasConditions(route: BaseRoute): boolean {
	return Boolean(route.has?.length || route.missing?.length);
}

function usesParam(text: string, params: string[]): boolean {
	return params.some((param) => new RegExp(`:${param}(?!\\w)`).test(text));
}

// next adds a Set-Cookie header for skew protection, it only makes sense on vercel
function isSkewCookie(header: { key: string; value: string }): boolean {
	return header.key.toLowerCase() === "set-cookie" && header.value.startsWith("__vdpl=");
}

export function collectHeaders(manifest: Pick<RoutesManifest, "headers">): Collected<HeaderRule> {
	const rules: HeaderRule[] = [];
	const unsupported: UnsupportedRule[] = [];

	for (const route of manifest.headers) {
		if (route.internal) continue;

		const headers = route.headers.filter((header) => !isSkewCookie(header));
		if (route.headers.length > 0 && headers.length === 0) continue;

		const fail = (reason: string) => unsupported.push({ kind: "header", source: route.source, reason });

		if (hasConditions(route)) {
			fail(CONDITIONS_REASON);
			continue;
		}

		const pattern = toPathPattern(route.source);

		if (!pattern) {
			fail(SOURCE_REASON);
			continue;
		}

		if (headers.some(({ key, value }) => usesParam(key, pattern.params) || usesParam(value, pattern.params))) {
			fail(HEADER_PARAM_REASON);
			continue;
		}

		if (pattern.bare) rules.push({ path: pattern.bare, headers });
		rules.push({ path: pattern.path, headers });
	}

	return { rules, unsupported, notes: [] };
}

export function immutableAssetsRule(basePath = ""): HeaderRule {
	return {
		path: `${basePath.replace(/\/$/, "")}/_next/static/*`,
		headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
	};
}

type RouteEntry = {
	route: RedirectRoute | RewriteRoute;
	kind: "redirect" | "rewrite";
	status: string;
};

export function collectRedirects(
	manifest: Pick<RoutesManifest, "redirects" | "rewrites">,
	{ force = false }: { force?: boolean } = {},
	basePath = "",
): Collected<RedirectRule> {
	const nextPrefix = `${basePath.replace(/\/$/, "")}/_next/`;
	const asset = `${nextPrefix}static/chunks/app.js`;
	const suffix = force ? "!" : "";
	const entries: RouteEntry[] = [];

	// same order next resolves them in
	for (const route of manifest.redirects) {
		// e.g. the trailing slash redirect, that's up to the host
		if (route.internal) continue;

		entries.push({ route, kind: "redirect", status: `${route.statusCode}${suffix}` });
	}

	for (const route of manifest.rewrites.beforeFiles) {
		// the rewrite next adds for assetPrefix, the export already has the files
		if (route.source.endsWith("/_next/:path+") && route.destination === `${nextPrefix}:path+`) continue;

		entries.push({ route, kind: "rewrite", status: `200${suffix}` });
	}
	for (const route of manifest.rewrites.afterFiles) entries.push({ route, kind: "rewrite", status: "200" });
	for (const route of manifest.rewrites.fallback) entries.push({ route, kind: "rewrite", status: "200" });

	const rules: RedirectRule[] = [];
	const unsupported: UnsupportedRule[] = [];
	const notes: UnsupportedRule[] = [];

	for (const { route, kind, status } of entries) {
		if (route.internal) continue;

		const fail = (reason: string) => unsupported.push({ kind, source: route.source, reason });

		if (hasConditions(route)) {
			fail(CONDITIONS_REASON);
			continue;
		}

		const pattern = toPathPattern(route.source);

		if (!pattern) {
			fail(SOURCE_REASON);
			continue;
		}

		const to = toDestination(route.destination, pattern.splat);

		if (!to) {
			fail(DESTINATION_REASON);
			continue;
		}

		if (patternMatches(pattern.path, asset)) {
			notes.push({ kind, source: route.source, reason: NEXT_ASSETS_NOTE });
		}

		if (pattern.bare) rules.push({ from: pattern.bare, to: withEmptySplat(to), status });
		rules.push({ from: pattern.path, to, status });
	}

	return { rules, unsupported, notes };
}
