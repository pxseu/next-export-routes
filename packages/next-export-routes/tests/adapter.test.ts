import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import adapter from "../src/adapter";
import type { RoutesManifest } from "../src/manifest";
import { setOptions } from "../src/options";

type BuildContext = Parameters<NonNullable<typeof adapter.onBuildComplete>>[0];

let root: string;
let distDir: string;
let outDir: string;

const empty: RoutesManifest = {
	headers: [],
	redirects: [],
	rewrites: { beforeFiles: [], afterFiles: [], fallback: [] },
};

const manifest: RoutesManifest = {
	headers: [{ source: "/:path*", headers: [{ key: "X-Frame-Options", value: "DENY" }] }],
	redirects: [
		{ source: "/:path+/", destination: "/:path+", internal: true, statusCode: 308 },
		{ source: "/old", destination: "/new", statusCode: 308 },
	],
	rewrites: { ...empty.rewrites, afterFiles: [{ source: "/info", destination: "/about" }] },
};

const immutable = "/_next/static/*\n  Cache-Control: public, max-age=31536000, immutable\n";

async function run(config: Record<string, unknown> = { output: "export" }, routes = manifest) {
	await writeFile(path.join(distDir, "routes-manifest.json"), JSON.stringify(routes));

	const ctx = {
		config,
		distDir,
		projectDir: root,
		// same shape next uses for exports, ids have a leading slash
		outputs: {
			staticFiles: [{ id: "/index.html", filePath: path.join(outDir, "/index.html"), pathname: "/index" }],
		},
	} as unknown as BuildContext;

	await adapter.onBuildComplete?.(ctx);
}

const read = (file: string) => readFile(path.join(outDir, file), "utf8");
const exists = (file: string) => Bun.file(path.join(outDir, file)).exists();

beforeEach(async () => {
	root = await mkdtemp(path.join(tmpdir(), "next-export-routes-"));
	distDir = path.join(root, ".next");
	outDir = path.join(root, "custom-out");

	await mkdir(distDir);
	await mkdir(outDir);
	await writeFile(path.join(outDir, "index.html"), "<html></html>");

	setOptions();
});

afterEach(async () => {
	await rm(root, { recursive: true, force: true });
	setOptions();
});

describe("adapter", () => {
	test("writes _headers and _redirects into the export directory", async () => {
		await run();

		expect(await read("_headers")).toBe(`/*\n  X-Frame-Options: DENY\n\n${immutable}`);
		expect(await read("_redirects")).toBe("/old /new 308\n/info /about 200\n");
	});

	test("does nothing for non-export builds", async () => {
		await run({ output: "standalone" });

		expect(await exists("_headers")).toBe(false);
		expect(await exists("_redirects")).toBe(false);
	});

	test("applies basePath to the immutable assets rule", async () => {
		await run({ output: "export", basePath: "/docs" }, empty);

		expect(await read("_headers")).toBe(`/docs${immutable}`);
	});

	test("keeps rules copied from public/ and adds the generated ones after", async () => {
		await writeFile(path.join(outDir, "_headers"), "/manual\n  X-Manual: 1\n");
		await writeFile(path.join(outDir, "_redirects"), "/manual /x 301\n");

		await run();

		expect(await read("_headers")).toBe(`/manual\n  X-Manual: 1\n\n/*\n  X-Frame-Options: DENY\n\n${immutable}`);
		expect(await read("_redirects")).toBe("/manual /x 301\n/old /new 308\n/info /about 200\n");
	});

	test("leaves copied files alone and writes nothing empty", async () => {
		await writeFile(path.join(outDir, "_redirects"), "/manual /x 301\n");

		setOptions({ immutableAssets: false });
		await run({ output: "export" }, empty);

		expect(await exists("_headers")).toBe(false);
		expect(await read("_redirects")).toBe("/manual /x 301\n");
	});

	test("forces redirects with force", async () => {
		setOptions({ force: true });
		await run();

		expect(await read("_redirects")).toBe("/old /new 308!\n/info /about 200\n");
	});

	test("warns about rules that also match /_next/static, but still writes them", async () => {
		const warn = spyOn(console, "warn").mockImplementation(() => {});

		try {
			await run(
				{ output: "export" },
				{
					...empty,
					redirects: [{ source: "/:path*", destination: "https://new.example/:path*", statusCode: 308 }],
				},
			);

			expect(String(warn.mock.calls[0]?.[0])).toContain("/_next/static");
			expect(await read("_redirects")).toBe("/* https://new.example/:splat 308\n");
		} finally {
			warn.mockRestore();
		}
	});

	describe("unsupported rules", () => {
		const unsupported: RoutesManifest = {
			...empty,
			headers: [{ source: "/:id(\\d+)", headers: [{ key: "X", value: "1" }] }],
			redirects: [{ source: "/old", destination: "/new", statusCode: 308 }],
		};

		test("warns and skips by default", async () => {
			const warn = spyOn(console, "warn").mockImplementation(() => {});

			try {
				await run({ output: "export" }, unsupported);

				expect(warn).toHaveBeenCalledTimes(1);
				expect(String(warn.mock.calls[0]?.[0])).toContain("header /:id(\\d+)");
				expect(await read("_redirects")).toBe("/old /new 308\n");
			} finally {
				warn.mockRestore();
			}
		});

		test("fails the build with onUnsupported: error", async () => {
			setOptions({ onUnsupported: "error" });

			await expect(run({ output: "export" }, unsupported)).rejects.toThrow("cannot be exported");
		});

		test("stays quiet with onUnsupported: ignore", async () => {
			const warn = spyOn(console, "warn").mockImplementation(() => {});

			try {
				setOptions({ onUnsupported: "ignore" });
				await run({ output: "export" }, unsupported);

				expect(warn).not.toHaveBeenCalled();
			} finally {
				warn.mockRestore();
			}
		});
	});
});
