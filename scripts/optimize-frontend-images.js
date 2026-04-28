/* eslint-disable no-console */
/**
 * Converts large front_end/src/images assets into AVIF/WebP responsive variants.
 *
 * Output:
 *   front_end/src/images/optimized/<name>-w{width}.{avif|webp}
 *   front_end/src/images/optimized/<name>-blur.webp
 *
 * Usage (from back_end):
 *   node scripts/optimize-frontend-images.js
 */

const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const repoRoot = path.resolve(__dirname, "..", "..");
const inputDir = path.join(repoRoot, "front_end", "src", "images");
const outputDir = path.join(inputDir, "optimized");

const widths = [640, 960, 1280, 1600];

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function isRasterImage(fileName) {
  return /\.(png|jpe?g)$/i.test(fileName);
}

function fileBase(fileName) {
  return fileName.replace(/\.(png|jpe?g)$/i, "");
}

async function encodeOne(inputPath, baseName) {
  const input = sharp(inputPath, { failOn: "none" });
  const meta = await input.metadata();

  const outputs = [];

  for (const w of widths) {
    const resized = sharp(inputPath, { failOn: "none" }).resize({
      width: w,
      withoutEnlargement: true,
    });

    const avifOut = path.join(outputDir, `${baseName}-w${w}.avif`);
    const webpOut = path.join(outputDir, `${baseName}-w${w}.webp`);

    // AVIF: great byte savings for photos. WebP as a fallback.
    await resized
      .clone()
      .avif({ quality: 50, effort: 4 })
      .toFile(avifOut);
    await resized
      .clone()
      .webp({ quality: 72, effort: 4 })
      .toFile(webpOut);

    outputs.push(avifOut, webpOut);
  }

  // Tiny blur placeholder.
  const blurOut = path.join(outputDir, `${baseName}-blur.webp`);
  await sharp(inputPath, { failOn: "none" })
    .resize({ width: 32, withoutEnlargement: true })
    .webp({ quality: 35, effort: 3 })
    .toFile(blurOut);
  outputs.push(blurOut);

  return { meta, outputs };
}

async function main() {
  ensureDir(outputDir);

  const files = fs
    .readdirSync(inputDir)
    .filter((f) => isRasterImage(f))
    .filter((f) => {
      const full = path.join(inputDir, f);
      const stat = fs.statSync(full);
      return stat.isFile() && stat.size > 120 * 1024; // focus on large images
    });

  if (files.length === 0) {
    console.log("No large raster images found in:", inputDir);
    return;
  }

  console.log(`Optimizing ${files.length} image(s) into: ${outputDir}`);

  let totalIn = 0;
  let totalOut = 0;

  for (const file of files) {
    const inputPath = path.join(inputDir, file);
    const stat = fs.statSync(inputPath);
    totalIn += stat.size;

    const baseName = fileBase(file);
    const { meta, outputs } = await encodeOne(inputPath, baseName);

    let outBytes = 0;
    for (const out of outputs) {
      outBytes += fs.statSync(out).size;
    }
    totalOut += outBytes;

    console.log(
      `- ${file} (${meta.width}x${meta.height}, ${Math.round(
        stat.size / 1024
      )} KB) -> ${Math.round(outBytes / 1024)} KB (variants)`
    );
  }

  console.log(
    `Done. Input: ${Math.round(totalIn / 1024)} KB, output variants: ${Math.round(
      totalOut / 1024
    )} KB`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

