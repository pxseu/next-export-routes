import { describe, expect, test } from "bun:test";
import { formatHeaders, formatRedirects } from "../src/format";

describe("formatHeaders", () => {
	test("returns an empty string without rules", () => {
		expect(formatHeaders([])).toBe("");
	});

	test("writes indented headers in blocks", () => {
		expect(
			formatHeaders([
				{
					path: "/*",
					headers: [
						{ key: "X-Frame-Options", value: "DENY" },
						{ key: "X-Content-Type-Options", value: "nosniff" },
					],
				},
				{
					path: "/_next/static/*",
					headers: [{ key: "Cache-Control", value: "immutable" }],
				},
			]),
		).toBe(
			"/*\n  X-Frame-Options: DENY\n  X-Content-Type-Options: nosniff\n\n/_next/static/*\n  Cache-Control: immutable\n",
		);
	});

	test("folds newlines in values", () => {
		expect(formatHeaders([{ path: "/", headers: [{ key: "Link", value: "<a>;\n  rel=preload" }] }])).toBe(
			"/\n  Link: <a>; rel=preload\n",
		);
	});
});

describe("formatRedirects", () => {
	test("returns an empty string without rules", () => {
		expect(formatRedirects([])).toBe("");
	});

	test("writes one rule per line", () => {
		expect(
			formatRedirects([
				{ from: "/old", to: "/new", status: "308" },
				{ from: "/a/*", to: "/b/:splat", status: "200" },
			]),
		).toBe("/old /new 308\n/a/* /b/:splat 200\n");
	});
});
