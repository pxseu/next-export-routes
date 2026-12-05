import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { NextAdapter } from "next";
import { formatHeaders, formatRedirects } from "./format";
import { readRoutesManifest } from "./manifest";
import { getOptions } from "./options";
import { collectHeaders, collectRedirects, immutableAssetsRule } from "./rules";
import type { UnsupportedBehavior, UnsupportedRule } from "./types";

const ADAPTER_NAME = "next-export-routes";

type BuildContext = Parameters<NonNullable<NextAdapter["onBuildComplete"]>>[0];

// works with a custom distDir too, every file's path is relative to the out dir
function resolveOutDir(ctx: Pick<BuildContext, "outputs" | "projectDir">): string {
	const file = ctx.outputs.staticFiles[0];

	if (!file) {
		return path.join(ctx.projectDir, "out");
	}

	return file.filePath.slice(0, file.filePath.length - file.id.length);
}

function format(rules: UnsupportedRule[]): string {
	return rules.map((rule) => `  - ${rule.kind} ${rule.source}: ${rule.reason}`).join("\n");
}

function report(unsupported: UnsupportedRule[], notes: UnsupportedRule[], behavior: UnsupportedBehavior): void {
	if (behavior === "ignore") return;

	if (unsupported.length > 0) {
		if (behavior === "error") {
			throw new Error(
				`[${ADAPTER_NAME}] ${unsupported.length} rule(s) cannot be exported:\n${format(unsupported)}`,
			);
		}

		console.warn(
			`[${ADAPTER_NAME}] skipping ${unsupported.length} rule(s) that cannot be exported:\n${format(unsupported)}`,
		);
	}

	// these are still written, the host just treats them a bit differently
	if (notes.length > 0) {
		console.warn(
			`[${ADAPTER_NAME}] ${notes.length} rule(s) may behave differently than in Next.js:\n${format(notes)}`,
		);
	}
}

async function readExisting(file: string): Promise<string> {
	try {
		return await readFile(file, "utf8");
	} catch {
		return "";
	}
}

// next copies public/_headers and public/_redirects into the export before this
// runs, so keep those rules first and add the generated ones after them
async function writeRules(file: string, existing: string, generated: string, separator: string): Promise<void> {
	if (!generated) return;

	const kept = existing.trimEnd();

	await writeFile(file, kept ? `${kept}${separator}${generated}` : generated);
}

const adapter: NextAdapter = {
	name: ADAPTER_NAME,
	async onBuildComplete(ctx) {
		if (ctx.config.output !== "export") return;

		const options = getOptions();
		const manifest = await readRoutesManifest(ctx.distDir);
		const outDir = resolveOutDir(ctx);

		const headersFile = path.join(outDir, "_headers");
		const redirectsFile = path.join(outDir, "_redirects");
		const existingHeaders = await readExisting(headersFile);
		const existingRedirects = await readExisting(redirectsFile);

		const headers = collectHeaders(manifest);
		const redirects = collectRedirects(manifest, options, ctx.config.basePath);

		if (options.immutableAssets) {
			headers.rules.push(immutableAssetsRule(ctx.config.basePath));
		}

		report([...headers.unsupported, ...redirects.unsupported], redirects.notes, options.onUnsupported);

		await writeRules(headersFile, existingHeaders, formatHeaders(headers.rules), "\n\n");
		await writeRules(redirectsFile, existingRedirects, formatRedirects(redirects.rules), "\n");
	},
};

export default adapter;
