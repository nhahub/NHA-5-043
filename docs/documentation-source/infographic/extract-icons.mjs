import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.resolve(HERE, "../../../Frontend/node_modules/lucide-react/dist/esm/icons");
const out = process.argv[2];
const names = process.argv.slice(3);
if (!out || names.length === 0) {
  console.error("usage: node extract-icons.mjs <icons.js> <icon-name> [icon-name...]");
  process.exit(1);
}

const icons = {};
for (const name of names) {
  let src = fs.readFileSync(path.join(DIR, `${name}.mjs`), "utf8");
  for (let hop = 0; hop < 3; hop++) {
    const m = src.match(/export \{ default \} from '\.\/([^']+)'/);
    if (!m) break;
    src = fs.readFileSync(path.join(DIR, m[1]), "utf8");
  }
  const start = src.indexOf("node: [");
  if (start < 0) throw new Error("no node array in " + name);
  let i = start + "node: ".length, depth = 0, end = -1;
  for (; i < src.length; i++) {
    if (src[i] === "[") depth++;
    else if (src[i] === "]") { depth--; if (depth === 0) { end = i + 1; break; } }
  }
  const literal = src.slice(start + "node: ".length, end).replace(/([{,]\s*)([A-Za-z0-9_]+)\s*:/g, '$1"$2":');
  const nodes = JSON.parse(literal);
  icons[name] = nodes.map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([k]) => k !== "key").map(([k, v]) => `${k}="${v}"`).join(" ")}/>`).join("");
}
fs.writeFileSync(out, `window.ICONS = ${JSON.stringify(icons, null, 0)};\n`);
console.log(Object.keys(icons).length, "icons written");
