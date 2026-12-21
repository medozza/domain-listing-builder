// Files in and out of the page.

export async function readFileBytes(file) {
  return new Uint8Array(await file.arrayBuffer());
}

let downloads; // the artifact's download capability, when the page runs as a Claude artifact
async function getDownloads() {
  if (downloads !== undefined) return downloads;
  const use = globalThis.claude && typeof globalThis.claude.use === "function" ? globalThis.claude.use : null;
  downloads = use ? await use("downloads").catch(() => null) : null;
  return downloads;
}
export async function canSave() {
  const d = await getDownloads();
  return !!d || !(globalThis.claude && globalThis.claude.use);
}

const MIME = { csv: "text/csv", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", zip: "application/zip", json: "application/json" };

/**
 * Offer a file to the person. Resolves "saved", or "declined" when they said no.
 * Throws with a readable message for anything else.
 */
export async function saveFile(name, data) {
  const ext = name.split(".").pop().toLowerCase();
  const blob = data instanceof Blob ? data : new Blob([data], { type: MIME[ext] || "application/octet-stream" });
  const d = await getDownloads();
  if (d) {
    try { await d.save({ filename: name, data: blob }); return "saved"; }
    catch (e) {
      const code = e && e.code;
      if (code === "declined") return "declined";
      if (code === "rate_limited") throw new Error("A save is already waiting for your answer. Finish that one first.");
      if (code === "host_unavailable") throw new Error("This app can't save files here. Open it in a browser on a computer to save files.");
      if (code === "rejected_extension" || code === "extension_not_enabled") throw new Error(`.${ext} files can't be saved from this view.`);
      throw new Error("Saving files isn't available in this view." + (e && e.message ? ` (${e.message})` : ""));
    }
  }
  if (globalThis.claude && globalThis.claude.use) throw new Error("Saving files isn't available in this view. Open the app in claude.ai to save files.");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return "saved";
}

export async function zipFiles(files) {
  const zip = new globalThis.JSZip();
  const used = new Set();
  for (const f of files) {
    let n = f.name, i = 2;
    while (used.has(n)) n = f.name.replace(/(\.\w+)$/, ` (${i++})$1`);
    used.add(n);
    zip.file(n, f.data);
  }
  return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
}
