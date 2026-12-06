import * as mupdf from "mupdf";
import fs from "node:fs";

const [, , file, out] = process.argv;
const doc = mupdf.Document.openDocument(fs.readFileSync(file), "application/pdf");
let text = `PAGES: ${doc.countPages()}\n`;
for (let i = 0; i < doc.countPages(); i++) {
  const page = doc.loadPage(i);
  text += `\n===== PAGE ${i + 1} =====\n` + page.toStructuredText("preserve-whitespace").asText();
}
if (out) fs.writeFileSync(out, text);
else process.stdout.write(text);
