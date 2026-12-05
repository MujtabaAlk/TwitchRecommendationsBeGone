import { createWriteStream } from "node:fs";
import path from "node:path";
import process from "node:process";
import { ZipArchive } from "archiver";
import { build } from "esbuild";
import fs from "fs-extra";

const [, , targetArg, modeArg = "development", ...rest] = process.argv;
const shouldZip = rest.includes("--zip");

if (targetArg !== "firefox" && targetArg !== "chrome") {
    console.error("Usage: node scripts/build.mjs <firefox|chrome> [development|production] [--zip]");
    process.exit(1);
}

const rootDir = process.cwd();
const outDir = path.join(rootDir, "dist", targetArg);
const manifestBasePath = path.join(rootDir, "src", "manifest.base.json");
const backgroundEntryPath = path.join(rootDir, "src", "background.ts");
const contentCssPath = path.join(rootDir, "src", "content", "injected.css");
const iconsSourceDir = path.join(rootDir, "icons");
const requiredIconDirs = ["color", "gray"];

await fs.ensureDir(outDir);
await fs.emptyDir(outDir);

await build({
    entryPoints: [backgroundEntryPath],
    bundle: true,
    format: "iife",
    platform: "browser",
    target: ["es2020"],
    outfile: path.join(outDir, "background.js"),
    sourcemap: modeArg !== "production",
    minify: modeArg === "production"
});

await fs.ensureDir(path.join(outDir, "content"));
await fs.copy(contentCssPath, path.join(outDir, "content", "injected.css"));

await fs.ensureDir(path.join(outDir, "icons"));
for (const iconDir of requiredIconDirs) {
    const sourceDir = path.join(iconsSourceDir, iconDir);
    if (!(await fs.pathExists(sourceDir))) {
        throw new Error(`Missing required icon directory: ${path.relative(rootDir, sourceDir)}`);
    }
    await fs.copy(sourceDir, path.join(outDir, "icons", iconDir));
}

const manifest = await fs.readJson(manifestBasePath);

const backgroundScriptPath = "background.js";
manifest.background = manifest.background ?? {};

if (targetArg === "firefox") {
    manifest.background = {
        ...manifest.background,
        scripts: [backgroundScriptPath]
    };
    delete manifest.background.service_worker;

    manifest.browser_specific_settings = {
        ...(manifest.browser_specific_settings ?? {}),
        gecko: {
            strict_min_version: "110.0",
            ...(manifest.browser_specific_settings?.gecko ?? {})
        }
    };
} else {
    manifest.background = {
        ...manifest.background,
        service_worker: backgroundScriptPath
    };
    delete manifest.background.scripts;

    delete manifest.browser_specific_settings;
    delete manifest.developer;
}

await fs.writeJson(path.join(outDir, "manifest.json"), manifest, { spaces: 2 });

if (!shouldZip) {
    console.log(`Built ${targetArg} extension in ${path.relative(rootDir, outDir)}`);
    process.exit(0);
}

const extension = targetArg === "firefox" ? "xpi" : "zip";
const packagesDir = path.join(rootDir, "dist", "packages");
await fs.ensureDir(packagesDir);

const packagePath = path.join(packagesDir, `testextension-${targetArg}.${extension}`);
await zipDirectory(outDir, packagePath);
console.log(`Packaged ${targetArg} extension: ${path.relative(rootDir, packagePath)}`);

function zipDirectory(sourceDir, outputPath) {
    return new Promise((resolve, reject) => {
        const output = createWriteStream(outputPath);
        const archive = new ZipArchive({ zlib: { level: 9 } });

        output.on("close", resolve);
        output.on("error", reject);
        archive.on("error", reject);

        archive.pipe(output);
        archive.directory(sourceDir, false);
        archive.finalize();
    });
}
