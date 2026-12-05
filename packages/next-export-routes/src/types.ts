/**
 * What to do with a rule that cannot be expressed in `_headers` or `_redirects`,
 * such as one using regex parameters or `has`/`missing` conditions.
 *
 * - `"warn"` logs the rule and skips it.
 * - `"error"` fails the build.
 * - `"ignore"` skips it silently.
 */
export type UnsupportedBehavior = "warn" | "error" | "ignore";

export interface ExportRoutesOptions {
	/**
	 * Mark the hashed build assets under `/_next/static/*` as immutable, the same
	 * way `next start` serves them.
	 *
	 * @default true
	 */
	immutableAssets?: boolean;

	/**
	 * Append `!` to redirects and `beforeFiles` rewrites so they win over
	 * existing files, like they do in Next.js. Netlify needs this, but some
	 * hosts (Cloudflare Pages) reject the suffix, so it's off by default.
	 *
	 * @default false
	 */
	force?: boolean;

	/**
	 * What to do with rules that cannot be expressed.
	 *
	 * @default "warn"
	 */
	onUnsupported?: UnsupportedBehavior;
}

export type ResolvedOptions = Required<ExportRoutesOptions>;

export interface HeaderRule {
	path: string;
	headers: Array<{ key: string; value: string }>;
}

export interface RedirectRule {
	from: string;
	to: string;
	status: string;
}

export interface UnsupportedRule {
	kind: "header" | "redirect" | "rewrite";
	source: string;
	reason: string;
}

export interface Collected<T> {
	rules: T[];
	unsupported: UnsupportedRule[];
	/** Rules that were written, but behave differently on hosts than in Next.js. */
	notes: UnsupportedRule[];
}
