import { describe, expect, test } from "bun:test";
import { encodeSpaces, patternMatches, toDestination, toPathPattern, withEmptySplat } from "../src/patterns";

describe("toPathPattern", () => {
	test.each([
		["/", "/", undefined],
		["/about", "/about", undefined],
		["/exact/page.html", "/exact/page.html", undefined],
		["/blog/:slug", "/blog/:slug", undefined],
		["/blog/:year/:slug", "/blog/:year/:slug", undefined],
		["/:path*", "/*", "path"],
		["/assets/:rest*", "/assets/*", "rest"],
		["/assets/:rest+", "/assets/*", "rest"],
		["/docs/:section/:path*", "/docs/:section/*", "path"],
	])("converts %p", (source, path, splat) => {
		expect(toPathPattern(source)).toMatchObject({ path, splat });
	});

	test.each(["/(.*)", "/:id(\\d+)", "/opt/:x?", "/a/:x*/b", "/a/:x+/b", "/files/{prefix}", "/*", "/wild*card"])(
		"rejects %p",
		(source) => {
			expect(toPathPattern(source)).toBeUndefined();
		},
	);
});

describe("toPathPattern params", () => {
	test("lists every parameter", () => {
		expect(toPathPattern("/blog/:year/:slug")?.params).toEqual(["year", "slug"]);
		expect(toPathPattern("/docs/:section/:path*")?.params).toEqual(["section", "path"]);
	});

	test("rejects a named :splat next to a wildcard", () => {
		expect(toPathPattern("/blog/:splat/:tail*")).toBeUndefined();
		expect(toPathPattern("/blog/:splat*")).toMatchObject({
			path: "/blog/*",
			splat: "splat",
		});
	});
});

describe("toDestination", () => {
	test("keeps destinations without parameters", () => {
		expect(toDestination("/about", undefined)).toBe("/about");
		expect(toDestination("https://example.com/", undefined)).toBe("https://example.com/");
	});

	test("keeps named parameters", () => {
		expect(toDestination("/posts/:slug", undefined)).toBe("/posts/:slug");
	});

	test("renames the source wildcard to :splat", () => {
		expect(toDestination("/news/:path*", "path")).toBe("/news/:splat");
		expect(toDestination("/news/:path+", "path")).toBe("/news/:splat");
		expect(toDestination("/news/:path", "path")).toBe("/news/:splat");
		expect(toDestination("https://example.com/:path*", "path")).toBe("https://example.com/:splat");
		expect(toDestination("/search?q=:path", "path")).toBe("/search?q=:splat");
	});

	test("keeps query strings and hashes", () => {
		expect(toDestination("/show/:id?sort=up", undefined)).toBe("/show/:id?sort=up");
		expect(toDestination("/a/:path*?from=:path#top", "path")).toBe("/a/:splat?from=:splat#top");
		expect(toDestination("/a?q=1", undefined)).toBe("/a?q=1");
	});

	test("does not rename parameters that only share a prefix", () => {
		expect(toDestination("/x/:pathname", "path")).toBe("/x/:pathname");
	});

	test("rejects leftover modifiers and regex groups", () => {
		expect(toDestination("/x/:other*", "path")).toBeUndefined();
		expect(toDestination("/x/:id(\\d+)", undefined)).toBeUndefined();
	});
});

describe("encodeSpaces", () => {
	test("encodes whitespace", () => {
		expect(encodeSpaces("/hello world")).toBe("/hello%20world");
		expect(encodeSpaces("/a\tb")).toBe("/a%09b");
		expect(encodeSpaces("/plain")).toBe("/plain");
	});
});

describe("patternMatches", () => {
	test.each([
		["/*", "/_next/static/a.js", true],
		["/_next/*", "/_next/static/a.js", true],
		["/_next/static/*", "/_next/static/a.js", true],
		["/:lang/*", "/_next/static/a.js", true],
		["/blog/*", "/_next/static/a.js", false],
		["/about", "/about", true],
		["/about", "/about/x", false],
		["/:slug", "/a.b", true],
	])("%p against %p", (pattern, pathname, expected) => {
		expect(patternMatches(pattern, pathname)).toBe(expected);
	});
});

describe("toPathPattern and toDestination edge cases", () => {
	test("strips wildcard modifiers in the query and hash too", () => {
		expect(toDestination("/view?files=:tail*", "tail")).toBe("/view?files=:splat");
		expect(toDestination("/view#:tail+", "tail")).toBe("/view#:splat");
		expect(toDestination("/view?files=:other*", "tail")).toBeUndefined();
	});

	test("adds a bare-prefix rule for :name* wildcards", () => {
		expect(toPathPattern("/docs/:path*")?.bare).toBe("/docs");
		expect(toPathPattern("/a/b/:path*")?.bare).toBe("/a/b");
		expect(toPathPattern("/docs/:path+")?.bare).toBeUndefined();
		expect(toPathPattern("/:path*")?.bare).toBeUndefined();
		expect(toPathPattern("/docs/:slug")?.bare).toBeUndefined();
	});

	test("decodes escaped literals", () => {
		expect(toPathPattern("/static\\.html")).toMatchObject({ path: "/static.html" });
		expect(toPathPattern("/a\\-b/:slug")).toMatchObject({ path: "/a-b/:slug" });
	});

	test("rejects escapes that would turn into host syntax", () => {
		expect(toPathPattern("/files/\\*")).toBeUndefined();
		expect(toPathPattern("/a\\:b")).toBeUndefined();
	});

	test("rejects non-portable and repeated param names", () => {
		expect(toPathPattern("/:_id")).toBeUndefined();
		expect(toPathPattern("/:1st")).toBeUndefined();
		expect(toPathPattern("/:id/:id")).toBeUndefined();
		expect(toPathPattern("/:id/x/:path*")).toMatchObject({ path: "/:id/x/*" });
	});
});

describe("withEmptySplat", () => {
	test.each([
		["/new/:splat", "/new"],
		["/:splat", "/"],
		["https://example.com/:splat", "https://example.com"],
		["/view?files=:splat", "/view?files="],
		["/static", "/static"],
	])("%p -> %p", (destination, expected) => {
		expect(withEmptySplat(destination)).toBe(expected);
	});
});
