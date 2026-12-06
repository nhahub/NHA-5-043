import * as mupdf from "mupdf";
import fs from "node:fs";
const [, , file, outDir, scale = "0.9"] = process.argv;
fs.mkdirSync(outDir, { recursive: true });
const doc = mupdf.Document.openDocument(fs.readFileSync(file), "application/pdf");
for (let i = 0; i < doc.countPages(); i++) {
  const png = doc.loadPage(i).toPixmap(mupdf.Matrix.scale(+scale, +scale), mupdf.ColorSpace.DeviceRGB, false, true).asPNG();
  fs.writeFileSync(`${outDir}/p${String(i + 1).padStart(2, "0")}.png`, png);
}
console.log(doc.countPages());
