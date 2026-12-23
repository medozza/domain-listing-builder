// Settings: currency, the never-export list, backup and restore, delete everything.
import { Download, Upload } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import { domainKey, localDate } from "../../js/core/util.js";
import { readFileBytes, saveFile } from "../../js/io.js";
import { ask, PageHead } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { message, useWorkspace } from "@/lib/workspace";

function Block({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return <section className="grid gap-4 rounded-lg border bg-background p-5 md:grid-cols-[16rem_1fr]"><div><h2 className="font-medium">{title}</h2><p className="mt-1 text-sm text-muted-foreground">{text}</p></div><div className="flex min-w-0 flex-col items-start gap-3">{children}</div></section>;
}

export function SettingsPage() {
  const ws = useWorkspace();
  const [cur, setCur] = React.useState(ws.settings.currency || "USD");
  const [blocked, setBlocked] = React.useState((ws.settings.blocked || []).join("\n"));
  const [word, setWord] = React.useState("");
  const file = React.useRef<HTMLInputElement>(null);
  const saveCur = () => { const v = cur.trim().toUpperCase(); if (!/^[A-Z]{3}$/.test(v)) return toast.error("Use a three-letter code such as USD."); setCur(v); void ws.saveSettings({ currency: v }); toast.success("Currency saved"); };
  const saveBlocked = () => {
    const keys: string[] = [], bad: string[] = [];
    for (const l of blocked.split(/[\s,;]+/).filter(Boolean)) { const k = domainKey(l); if (k) keys.push(k); else bad.push(l); }
    const list = [...new Set(keys)];
    void ws.saveSettings({ blocked: list }); setBlocked(list.join("\n"));
    if (bad.length) toast.error(`Not domain names, left out: ${bad.join(", ")}`); else toast.success("Never-export list saved");
  };
  const backup = async () => { try { if ((await (saveFile as any)(`Listing builder backup ${localDate()}.json`, await ws.backup())) === "saved") toast.success("Backup saved"); } catch (e) { toast.error(message(e)); } };
  const restore = async (f: File) => {
    try {
      const data = JSON.parse(new TextDecoder().decode(await (readFileBytes as any)(f)));
      if (data.app !== "domain-listing-builder") throw new Error("This isn't a backup from this app.");
      if (!(await ask(`Restore ${data.domains?.length || 0} domains and ${data.profiles?.length || 0} marketplaces?`, "Restore", { detail: "Items with the same name are replaced. Nothing else is deleted." }))) return;
      await ws.restore(data);
      setCur(ws.settings.currency); setBlocked((ws.settings.blocked || []).join("\n"));
      toast.success("Backup restored");
    } catch (e) { toast.error("Couldn't restore: " + message(e)); }
  };
  const wipe = async () => {
    if (!(await ask("Delete everything in this app?", "Delete everything", { danger: true, detail: "This can't be undone. Download a backup first if you may want it back." }))) return;
    try { await ws.wipe(); setWord(""); setBlocked(""); setCur("USD"); toast.success("Everything was deleted"); } catch (e) { toast.error("Deleting stopped: " + message(e)); }
  };
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4 p-4 md:p-6">
      <PageHead title="Settings" />
      <Block title="Currency" text="Used for domains that have none of their own.">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); saveCur(); }}><Input aria-label="Currency" className="h-9 w-24 uppercase" maxLength={3} value={cur} onChange={(e) => setCur(e.target.value)} /><Button size="lg" variant="outline" type="submit">Save currency</Button></form>
      </Block>
      <Block title="Never export" text="Domains that never go into any file, such as your own company's.">
        <Textarea aria-label="Never export, one domain per line" className="min-h-28 font-mono" placeholder={"example.com"} value={blocked} onChange={(e) => setBlocked(e.target.value)} />
        <Button size="lg" variant="outline" onClick={saveBlocked}>Save list</Button>
      </Block>
      <Block title="Backup" text="One file with your domains, marketplaces, history and settings.">
        <div className="flex flex-wrap gap-2"><Button size="lg" onClick={() => void backup()}><Download />Download backup</Button><Button size="lg" variant="outline" onClick={() => file.current?.click()}><Upload />Restore from a backup</Button></div>
        <input ref={file} type="file" accept=".json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void restore(f); }} />
      </Block>
      <Block title="Delete everything" text="Removes all domains, marketplaces and history from this app. Your listings on the sites stay.">
        <div className="flex flex-wrap gap-2"><Input aria-label="Type DELETE to confirm" className="h-9 w-48" placeholder="Type DELETE" value={word} onChange={(e) => setWord(e.target.value)} /><Button size="lg" variant="destructive" disabled={word.trim() !== "DELETE"} onClick={() => void wipe()}>Delete everything</Button></div>
      </Block>
    </div>
  );
}
