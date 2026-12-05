import { defineConfig } from "tsdown";

export default defineConfig({
	entry: ["./src/index.ts", "./src/adapter.ts"],
	clean: true,
	dts: {
		compilerOptions: {
			composite: false,
		},
	},
	format: ["esm", "cjs"],
	platform: "node",
	target: false,
	// `import.meta.url` is used to locate the adapter, so shim it for CJS.
	shims: true,
	checks: {
		legacyCjs: false,
	},
	outExtensions({ format }) {
		if (format === "cjs") {
			return { js: ".cjs", dts: ".d.cts" };
		}

		return { js: ".js", dts: ".d.ts" };
	},
});
