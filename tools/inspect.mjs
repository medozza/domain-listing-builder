import "../tests/setup.mjs";
import { readFile } from "node:fs/promises";
import { analyzeTemplate } from "../js/core/template.js";
for (const f of process.argv.slice(2)) {
  const t = await analyzeTemplate(f.split("/").pop(), new Uint8Array(await readFile(f)));
  const { preview, ...rest } = t;
  console.log("=====", f);
  console.log(JSON.stringify({ ...rest, cols: rest.cols.map(c => `${c.letter} [${c.raw}] sample=${JSON.stringify(c.sample)} list=${c.list ? c.list.length + ":" + c.list.slice(0,4).join("|") : "-"}`) }, null, 1));
}
