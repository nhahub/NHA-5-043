import * as mupdf from "mupdf";
import fs from "node:fs";
import path from "node:path";

const [, , file, outDir, pagesArg = "1"] = process.argv;
fs.mkdirSync(outDir, { recursive: true });
const doc = mupdf.Document.openDocument(fs.readFileSync(file), "application/pdf");
const pages = pagesArg.split(",").map(Number);

for (const p of pages) {
  const page = doc.loadPage(p - 1);
  const png = page.toPixmap(mupdf.Matrix.scale(1.5, 1.5), mupdf.ColorSpace.DeviceRGB, false, true).asPNG();
  fs.writeFileSync(path.join(outDir, `page${p}.png`), png);

  let n = 0;
  page.toStructuredText("preserve-images").walk({
    onImageBlock(bbox, transform, image) {
      n++;
      const pix = image.toPixmap();
      const out = path.join(outDir, `p${p}_img${n}_${pix.getWidth()}x${pix.getHeight()}.png`);
      let rgb = pix;
      try { if (pix.getColorSpace() && pix.getColorSpace().getName() !== "DeviceRGB") rgb = pix.convertToColorSpace(mupdf.ColorSpace.DeviceRGB, true); } catch {}
      fs.writeFileSync(out, rgb.asPNG());
      console.log(out, "bbox", bbox.map((v) => Math.round(v)).join(","));
    },
  });
}
