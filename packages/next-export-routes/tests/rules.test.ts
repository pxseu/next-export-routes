import { describe, expect, test } from "bun:test";
import type { Rewrites } from "../src/manifest";
import { collectHeaders, collectRedirects, immutableAssetsRule } from "../src/rules";

const noRewrites: Rewrites = { beforeFiles: [], afterFiles: [], fallback: [] };

describe("collectHeaders", () => {
	test("converts header routes", () => {
		const result = collectHeaders({
			headers: [
				{ source: "/", headers: [{ key: "X-Frame-Options", value: "DENY" }] },
				{ source: "/blog/:slug", headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
			],
		});

		expect(result.rules).toEqual([
			{ path: "/", headers: [{ key: "X-Frame-Options", value: "DENY" }] },
			{ path: "/blog/:slug", headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
		]);
		expect(result.unsupported).toEqual([]);
	});

	test("writes a bare-prefix rule before :name* wildcards", () => {
		const result = collectHeaders({
			headers: [
				{ source: "/docs/:path*", headers: [{ key: "X-A", value: "1" }] },
				{ source: "/:path*", headers: [{ key: "X-B", value: "1" }] },
			],
		});

		expect(result.rules.map((rule) => rule.path)).toEqual(["/docs", "/docs/*", "/*"]);
	});

	test("reports conditions, inexpressible sources and params in headers", () => {
		const result = collectHeaders({
			headers: [
				{ source: "/a", headers: [{ key: "X", value: "1" }], has: [{ type: "query", key: "x" }] },
				{ source: "/b", headers: [{ key: "X", value: "1" }], missing: [{ type: "cookie", key: "y" }] },
				{ source: "/:id(\\d+)", headers: [{ key: "X", value: "1" }] },
				{ source: "/docs/:path*", headers: [{ key: "X-Path", value: ":path" }] },
				{ source: "/u/:id", headers: [{ key: "X-User-:id", value: "1" }] },
				{ source: "/blog/:slug", headers: [{ key: "X-Note", value: "time: 12:00, :slugger" }] },
			],
		});

		expect(result.rules.map((rule) => rule.path)).toEqual(["/blog/:slug"]);
		expect(result.unsupported.map((rule) => rule.source)).toEqual([
			"/a",
			"/b",
			"/:id(\\d+)",
			"/docs/:path*",
			"/u/:id",
		]);
	});

	test("skips internal routes and the skew protection cookie", () => {
		const cookie = { key: "Set-Cookie", value: "__vdpl=abc; Path=/; HttpOnly" };
		const result = collectHeaders({
			headers: [
				{ source: "/:path*", headers: [{ key: "X", value: "1" }], internal: true },
				{ source: "/:path*", headers: [cookie] },
				{ source: "/a", headers: [cookie, { key: "X-A", value: "1" }] },
			],
		});

		expect(result.rules).toEqual([{ path: "/a", headers: [{ key: "X-A", value: "1" }] }]);
	});
});

describe("immutableAssetsRule", () => {
	test("targets /_next/static and respects basePath", () => {
		expect(immutableAssetsRule().path).toBe("/_next/static/*");
		expect(immutableAssetsRule("/docs").path).toBe("/docs/_next/static/*");
		expect(immutableAssetsRule("/docs/").path).toBe("/docs/_next/static/*");
	});
});

describe("collectRedirects", () => {
	test("keeps the order and status codes Next.js uses", () => {
		const result = collectRedirects({
			redirects: [
				{ source: "/r", destination: "/x", statusCode: 308 },
				{ source: "/t", destination: "/x", statusCode: 307 },
			],
			rewrites: {
				beforeFiles: [{ source: "/before", destination: "/x" }],
				afterFiles: [{ source: "/after/:rest*", destination: "/x/:rest*" }],
				fallback: [{ source: "/:path*", destination: "/404" }],
			},
		});

		expect(result.rules).toEqual([
			{ from: "/r", to: "/x", status: "308" },
			{ from: "/t", to: "/x", status: "307" },
			{ from: "/before", to: "/x", status: "200" },
			{ from: "/after", to: "/x", status: "200" },
			{ from: "/after/*", to: "/x/:splat", status: "200" },
			{ from: "/*", to: "/404", status: "200" },
		]);
	});

	test("forces redirects and beforeFiles rewrites with force", () => {
		const result = collectRedirects(
			{
				redirects: [{ source: "/r", destination: "/x", statusCode: 308 }],
				rewrites: {
					beforeFiles: [{ source: "/before", destination: "/x" }],
					afterFiles: [{ source: "/after", destination: "/x" }],
					fallback: [],
				},
			},
			{ force: true },
		);

		expect(result.rules.map((rule) => rule.status)).toEqual(["308!", "200!", "200"]);
	});

	test("skips the rules Next.js adds itself", () => {
		const result = collectRedirects(
			{
				redirects: [{ source: "/:path+/", destination: "/:path+", internal: true, statusCode: 308 }],
				rewrites: {
					beforeFiles: [
						{ source: "/cdn/_next/:path+", destination: "/docs/_next/:path+" },
						{ source: "/x", destination: "/y" },
					],
					afterFiles: [],
					fallback: [],
				},
			},
			{},
			"/docs",
		);

		expect(result.rules).toEqual([{ from: "/x", to: "/y", status: "200" }]);
	});

	test("reports unsupported rules with their kind and reason", () => {
		const result = collectRedirects({
			redirects: [
				{ source: "/id/:id(\\d+)", destination: "/x/:id", statusCode: 308 },
				{ source: "/cond", destination: "/x", statusCode: 308, has: [{ type: "query", key: "a" }] },
			],
			rewrites: { ...noRewrites, afterFiles: [{ source: "/a/:path*", destination: "/b/:other*" }] },
		});

		expect(result.rules).toEqual([]);
		expect(result.unsupported).toEqual([
			{ kind: "redirect", source: "/id/:id(\\d+)", reason: "the source pattern cannot be expressed" },
			{ kind: "redirect", source: "/cond", reason: "has/missing conditions are not supported" },
			{ kind: "rewrite", source: "/a/:path*", reason: "the destination pattern cannot be expressed" },
		]);
	});

	test("notes rules that also match /_next/static, respecting basePath", () => {
		const redirects = [
			{ source: "/:path*", destination: "https://new.example/:path*", statusCode: 308 },
			{ source: "/blog/:path*", destination: "/posts/:path*", statusCode: 308 },
		];

		expect(collectRedirects({ redirects, rewrites: noRewrites }).notes.map((note) => note.source)).toEqual([
			"/:path*",
		]);

		const scoped = [{ source: "/docs/:path*", destination: "/x/:path*", statusCode: 308 }];
		expect(collectRedirects({ redirects: scoped, rewrites: noRewrites }, {}, "/docs").notes).toHaveLength(1);
		expect(collectRedirects({ redirects: scoped, rewrites: noRewrites }).notes).toHaveLength(0);
	});
});
