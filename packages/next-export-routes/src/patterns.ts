export interface PathPattern {
	/** The pattern in `_headers`/`_redirects` syntax. */
	path: string;
	/** The name of the Next.js parameter that became the trailing `*`, if any. */
	splat?: string;
	/**
	 * Set when the wildcard was `:name*`, which in Next.js also matches the bare
	 * prefix (`/docs/:path*` matches `/docs`). Hosts don't all do that for
	 * `/docs/*`, so this is the extra rule to write for it.
	 */
	bare?: string;
	/** Every parameter name in the source, including the splat. */
	params: string[];
}

const WILDCARD_SEGMENT = /^:(\w+)([*+])$/;
const NAMED_SEGMENT = /^:(\w+)$/;
// letter-led, so Cloudflare Pages accepts them as placeholders
const PORTABLE_NAME = /^[A-Za-z]\w*$/;

/**
 * Converts a Next.js `source` into the `_headers`/`_redirects` path syntax,
 * which only supports exact segments, `:name` and a trailing `*`.
 *
 * `/:path+` maps to `*` too, which can also match an empty rest (`/docs/`).
 *
 * @returns `undefined` when the source uses syntax that can't be expressed,
 * like regex params, optional params, a wildcard that isn't last, or param
 * names that aren't portable (`:_id`, `:id/:id`).
 */
export function toPathPattern(source: string): PathPattern | undefined {
	const segments = source.split("/");
	const result: string[] = [];
	const params: string[] = [];
	let splat: string | undefined;
	let optional = false;

	for (const [index, segment] of segments.entries()) {
		const wildcard = WILDCARD_SEGMENT.exec(segment);
		const named = NAMED_SEGMENT.exec(segment);

		if (wildcard?.[1] && index === segments.length - 1) {
			result.push("*");
			splat = wildcard[1];
			optional = wildcard[2] === "*";
			params.push(wildcard[1]);
		} else if (named?.[1]) {
			result.push(segment);
			params.push(named[1]);
		} else {
			// `\.` and friends are just escaped literals in path-to-regexp, but an
			// escaped `*` or `:` would turn into syntax on the host
			if (/\\[:*]/.test(segment)) return undefined;

			const literal = segment.replace(/\\(.)/g, "$1");

			if (/[:*+?(){}\\]/.test(segment.replace(/\\./g, ""))) return undefined;

			result.push(literal);
		}
	}

	if (params.some((param) => !PORTABLE_NAME.test(param))) return undefined;
	if (new Set(params).size !== params.length) return undefined;

	// the wildcard is exposed as :splat, so a named :splat would collide with it
	if (splat && splat !== "splat" && params.includes("splat")) return undefined;

	const path = result.join("/") || "/";
	const bare = optional && path !== "/*" ? path.slice(0, -2) || "/" : undefined;

	return { path, splat, bare, params };
}

/**
 * Converts a Next.js `destination`, renaming the source's trailing wildcard
 * parameter to `:splat`. Next.js compiles `*`/`+` modifiers in the query and
 * hash too, so those get the same treatment.
 *
 * @returns `undefined` when params still have modifiers or regex groups after
 * conversion.
 */
export function toDestination(destination: string, splat: string | undefined): string | undefined {
	const converted = splat ? destination.replace(new RegExp(`:${splat}[*+]?(?!\\w)`, "g"), ":splat") : destination;

	return /:\w+[*+(]/.test(converted) ? undefined : converted;
}

/**
 * Fills `:splat` with an empty match, for the bare-prefix rule. Next.js drops
 * the slash in front of an empty wildcard, so `/new/:splat` becomes `/new`.
 */
export function withEmptySplat(destination: string): string {
	const split = destination.search(/[?#]/);
	const pathname = split === -1 ? destination : destination.slice(0, split);
	const rest = split === -1 ? "" : destination.slice(split);

	const filled = pathname.replace(/\/:splat(?!\w)/g, "").replace(/:splat(?!\w)/g, "");

	return (filled || "/") + rest.replace(/:splat(?!\w)/g, "");
}

/** Spaces would split a `_headers`/`_redirects` line, so encode them. */
export function encodeSpaces(value: string): string {
	return value.replace(/\s/g, (char) => encodeURIComponent(char));
}

/**
 * Whether a converted pattern matches `pathname`, using the host semantics:
 * `:name` is one segment and a trailing `*` is the rest of the path.
 */
export function patternMatches(pattern: string, pathname: string): boolean {
	const regex = pattern
		.split("/")
		.map((segment) => {
			if (segment === "*") return ".*";
			if (segment.startsWith(":")) return "[^/]+";
			return segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		})
		.join("/");

	return new RegExp(`^${regex}$`).test(pathname);
}
