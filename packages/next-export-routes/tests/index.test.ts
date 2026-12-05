import { afterEach, describe, expect, test } from "bun:test";
import type { NextConfig } from "next";
import { withExportRoutes } from "../src/index";
import { DEFAULT_OPTIONS, getOptions, setOptions } from "../src/options";

afterEach(() => {
	setOptions();
});

describe("withExportRoutes", () => {
	test("points adapterPath at the adapter for export builds", () => {
		const config = withExportRoutes({ output: "export", trailingSlash: true });

		expect(config).toMatchObject({ output: "export", trailingSlash: true });
		expect(config.adapterPath?.endsWith("adapter.js")).toBe(true);
	});

	test("leaves other builds untouched", () => {
		const input: NextConfig = { output: "standalone" };

		expect(withExportRoutes(input)).toBe(input);
		expect(withExportRoutes({})).toEqual({});
	});

	test("refuses to replace another adapter", () => {
		expect(() => withExportRoutes({ output: "export", adapterPath: "/some/other/adapter.js" })).toThrow(
			"an adapter is already set",
		);

		process.env.NEXT_ADAPTER_PATH = "/host/adapter.js";

		try {
			expect(() => withExportRoutes({ output: "export" })).toThrow("/host/adapter.js");
		} finally {
			delete process.env.NEXT_ADAPTER_PATH;
		}
	});

	test("is idempotent", () => {
		const once = withExportRoutes({ output: "export" });

		expect(withExportRoutes(once).adapterPath).toBe(once.adapterPath);
	});

	test("wraps config functions and registers options when they resolve", async () => {
		const config = withExportRoutes(async (phase) => ({ output: "export" as const, env: { phase } }), {
			force: true,
		});

		expect(getOptions().force).toBe(false);

		const resolved = await config("phase-production-build", { defaultConfig: {} });

		expect(resolved).toMatchObject({ output: "export", env: { phase: "phase-production-build" } });
		expect(getOptions().force).toBe(true);
	});

	test("only registers options for export configs, merged with defaults", () => {
		withExportRoutes({ output: "export" }, { force: true, onUnsupported: undefined });
		withExportRoutes({ output: "standalone" }, { force: false });

		expect(getOptions()).toEqual({ ...DEFAULT_OPTIONS, force: true });
	});
});
