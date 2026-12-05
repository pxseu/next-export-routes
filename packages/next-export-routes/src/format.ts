import { encodeSpaces } from "./patterns";
import type { HeaderRule, RedirectRule } from "./types";

// a newline in a value would end the rule, so fold them
export function formatHeaders(rules: HeaderRule[]): string {
	if (rules.length === 0) return "";

	const blocks = rules.map((rule) =>
		[
			encodeSpaces(rule.path),
			...rule.headers.map(({ key, value }) => `  ${key}: ${value.replace(/\s*[\r\n]+\s*/g, " ")}`),
		].join("\n"),
	);

	return `${blocks.join("\n\n")}\n`;
}

export function formatRedirects(rules: RedirectRule[]): string {
	if (rules.length === 0) return "";

	const lines = rules.map((rule) => `${encodeSpaces(rule.from)} ${encodeSpaces(rule.to)} ${rule.status}`);

	return `${lines.join("\n")}\n`;
}
