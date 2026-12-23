// What each marketplace charges, where it lives and how its upload goes, looked up by preset id.
// Commissions are what the seller pays. status: "ok" (the site's own page or a current article),
// "check" (old or unclear source, confirm it), "none" (no published rate found). Never guess a rate here.
import { PRESETS } from "./presets-list.js";

export const CHECKED = "2026-12-23";
// fee: label, percent (a number or [low, high]), own = a buyer you bring yourself or a service, so not part of the headline rate
const fee = (label, pct, own = false) => ({ label, lo: Array.isArray(pct) ? pct[0] : pct, hi: Array.isArray(pct) ? pct[1] : pct, own });

export const FACTS = {
  afternic: {
    site: "afternic.com", status: "ok", min: 15,
    fees: [fee("Basic plan, on their nameservers", 15), fee("Basic plan, other nameservers", 25), fee("Boost plan (the default), on their nameservers", 20), fee("Boost plan, other nameservers", 30), fee("Your own checkout link", 5, true)],
    source: "https://www.afternic.com/legal/agreements/pricing-and-fees",
    warn: "Choose Update, never Replace. Replace deletes every listing that isn't in this file.",
    steps: ["Open Afternic's bulk upload page", "Choose Update", "Upload the file", "Check Upload History after a few hours"],
    rules: ["Min offer at least $20", "Lease to own needs a buy now price from $495 to $5M", "An empty cell leaves that setting as it is"],
  },
  sedo: {
    site: "sedo.com", status: "ok",
    fees: [fee("Buy now, with the domain parked at Sedo", 10), fee("Other marketplace sales", 15), fee("Sold through a partner site (SedoMLS)", 20), fee("Transfer service for your own buyer", 3, true)],
    source: "https://sedo.com/us/sedo/farewell-minimum-fee",
    warn: "Choose Import, never Sync. Sync deletes every listing that isn't in this file.",
    steps: ["Open Sedo's Bulk Uploader", "Choose Import", "Upload the file"],
    rules: ["Sedo checks that you own each new domain"],
  },
  atom: {
    site: "atom.com", status: "ok",
    fees: [fee("Standard", 7.5), fee("Plus", 15), fee("Premium", [15, 30])],
    source: "https://www.namesilo.com/blog/en/domain-marketplace/domain-marketplaces-compared-transfer-speed-escrow-and-fees",
    sourceName: "NameSilo's comparison, 2 Dec 2026",
    steps: ["Upload the file in your Atom dashboard", "Wait for Atom's review"],
    rules: ["Atom may approve a different price"],
  },
  saw: {
    site: "saw.com", status: "ok", min: 75,
    fees: [fee("You handle the buyer", 9), fee("Sold by a Saw broker ($250 minimum)", 15)],
    source: "https://saw.com/fee-schedule/",
    steps: ["Upload the file in your Saw.com account", "Point the domains to Saw's nameservers at your registrar"],
    rules: ["With no minimum offer, Saw uses $500", "Brokered is set to No and the lander to Random. Change them under Edit columns"],
    ns: ["NS1.SAWSELLS.COM", "NS2.SAWSELLS.COM"],
  },
  deqo: {
    site: "deqo.com", status: "ok",
    fees: [fee("Every sale, on every plan", 10)],
    source: "https://www.deqo.com/domain-portfolio",
    steps: ["Open Deqo's Import page", "Leave Estimated Value Source on None", "Upload the file"],
    rules: ["Buy now price at least $95", "Imports add tags and never remove them", "New names come in unverified"],
  },
  perfectdomains: {
    site: "perfectdomain.com", status: "ok",
    fees: [fee("Domain pointed or forwarded to them", 10), fee("Featured, or not pointed to them", [10, 15])],
    source: "https://perfectdomain.com/sell-my-domain",
    steps: ["Upload the file in your PerfectDomain account", "Point or forward the domains to them, which also verifies them"],
    rules: ["Both prices are optional"],
    ns: ["ns1.perfectdomain.com", "ns2.perfectdomain.com"],
  },
  daaz: {
    site: "daaz.com", status: "ok",
    fees: [fee("Marketplace sale", 9), fee("DaaZ Secure, for your own buyer", 5, true), fee("Your own checkout link", 4, true)],
    source: "https://daaz.com/selling-guide/",
    steps: ["Upload the file in your DaaZ account", "Point the domains to DaaZ's nameservers for its sales pages"],
    rules: ["Category has to be one of DaaZ's own names", "The currency is written in small letters (usd)"],
    ns: ["ns1.daaz.org", "ns2.daaz.org"],
  },
  domainagents: {
    site: "domainagents.com", status: "check",
    fees: [fee("Negotiated sale: the buyer pays the fees", 0), fee("Buy now sale, plus half of the escrow fee", 10)],
    source: "https://domainnamewire.com/2016/03/24/domainagents-launches-updated-marketplace/",
    sourceName: "a 2016 article",
    steps: ["Open Upload Domains, then Upload A CSV File", "Choose the portfolio and the Default Minimum Offer", "Upload the file"],
    rules: ["The file only carries the domain and its buy now price", "Sold names come off under Manage Domains"],
  },
  spaceship: {
    site: "spaceship.com", status: "ok",
    fees: [fee("SellerHub sale", 10), fee("Your own checkout link", 5, true)],
    source: "https://www.spaceship.com/en-GB/sellerhub/",
    steps: ["Open SellerHub, then Domains, Import domains", "Upload the file"],
    rules: ["Domains registered elsewhere need an ownership check first", "For Sale Page is on for every domain. Change it under Edit columns"],
  },
  unstoppable: {
    site: "unstoppabledomains.com", status: "ok",
    fees: [fee("Every sale", 3)],
    source: "https://unstoppabledomains.freshdesk.com/support/solutions/articles/48001275384-how-to-list-domains-for-sale",
    steps: ["Add and verify domains registered elsewhere (List for Sale, Registered elsewhere)", "Open Marketplace, List for Sale, List via CSV", "Upload the file"],
    rules: ["Lease-to-own down payment and fee split use their defaults"],
  },
  dynadot: {
    site: "dynadot.com", status: "ok",
    fees: [fee("Marketplace sale", 10), fee("Your own buyer (New Lead)", 5, true)],
    source: "https://www.dynadot.com/help/question/domain-sale-process",
    warn: "Leave “Cancel existing listings not listed in the XLSX file” unticked. It cancels every listing missing from this file.",
    steps: ["Add and verify names registered elsewhere first, or Dynadot skips them", "Open Aftermarket, Seller, My Listings, Bulk Upload", "Tick “Set installment payment plan to max…”", "Upload the file"],
    rules: ["Listings with the same name are overwritten", "No for-sale page for names registered elsewhere", "Sold names come off in My Listings"],
  },
  namepros: {
    site: "namepros.com", status: "ok",
    fees: [fee("Sales page (escrow is separate)", 0)],
    source: "https://www.namepros.com/parking/help/park/",
    warn: "Don't use Re-run import on an older file. It applies every old value again.",
    steps: ["Open Import domain names, CSV file upload", "Choose the file, then Preview", "Press Add domains"],
    rules: ["Whole US dollars only", "Empty cells keep each setting as it is", "Domains not in the file are left alone"],
  },
  domaineasy: {
    site: "domaineasy.com", status: "ok",
    fees: [fee("Every sale (brokers set their own rate)", 9)],
    source: "https://domaineasy.com/pricing",
    steps: ["Open My Domains, Add Domains, Bulk Upload", "Upload the file and press Continue", "Point the domains to DomainEasy's nameservers, then they go live"],
    rules: ["Lease to own takes 12, 24, 36, 60 or 80 months", "Theme is set to Minimal. Change it under Edit columns"],
    ns: ["ns1.domaineasy.com", "ns2.domaineasy.com"],
  },
  aftermarket: {
    site: "aftermarket.com", status: "check",
    fees: [fee("Sale without a broker", 0), fee("Sold by their broker", 15, true)],
    source: "https://aftermarket.com/",
    sourceName: "their home page, which also says “low commission”",
    steps: ["Open Add Domains, Bulk Import", "Upload the file and match the columns (same names)", "Press Import, then Refresh"],
    rules: ["Check one domain after your first import: their help doesn't say if an empty cell clears a value"],
  },
  fruits: {
    site: "fruits.co", status: "ok",
    fees: [fee("Every sale, everything included", 9.9)],
    source: "https://fruits.co/explore/seller",
    steps: ["Upload the file in your Fruits account"],
    rules: ["Price 0 means the domain takes offers", "One ID check before your first payout", "Net or gross pricing follows your account setting"],
    ns: ["ns1.gofruits.co", "ns2.gofruits.co"],
  },
  nameshift: {
    site: "nameshift.com", status: "ok",
    fees: [fee(".com, .net and other general endings", 6.5), fee("Country endings, by sales per month", [5.5, 10])],
    source: "https://nameshift.com/en-gb/commission",
    steps: ["Drag the file into Nameshift's Import box"],
    rules: ["Each row is added or updated", "Check a couple of domains after your first import: their help doesn't describe this format"],
  },
  dnx: {
    site: "dnx.com", status: "none", fees: [],
    steps: ["Open My Domains, Import, Import from CSV", "Choose the file", "Pick the Domain column, then each price column by its name"],
    rules: ["Prices in the file can replace prices already saved there"],
  },
  above: {
    site: "above.com", status: "ok",
    fees: [fee("Marketplace sale", 3)],
    source: "https://www.above.com/blog/?p=3484",
    warn: "Try one name first. A file overwrites the saved data of names already there, so Paid, Acquired Date and Authcode may be cleared.",
    steps: ["Open Portfolio Manager, Add Domains", "For new names choose Add New Domains. For price changes choose Update Existing Domains, Only Update Domain Datapoints", "Pick the folder and upload the file"],
    rules: ["Files up to 5 MB", "Names are listed as Make Offer by default"],
  },
  nameclub: {
    site: "nameclub.com", status: "ok",
    fees: [fee("Every sale", 10)],
    source: "https://domaininvesting.com/dynadot-launches-nameclub-marketplace/",
    sourceName: "DomainInvesting.com, at its launch",
    steps: ["Open Manage Domains, Other Registrars, Add Domains", "Choose Upload your list of domain names and upload the file", "Pass the ownership check (Verify Status)"],
    rules: ["This file is for names held at other registrars. Your Dynadot names show there already", "The for-sale lander is off. Change it under Edit columns"],
  },
  brandstore: {
    site: "brandstore.com", status: "ok",
    fees: [fee("Every sale", 5)],
    source: "https://www.brandstore.com/sell-domains/",
    steps: ["Open Dashboard, Selling, Add Domain, Import domains", "Drop the file in"],
    rules: ["Min offer from $100 to $1,000,000", "Buy now from $100 to $10,000,000", "Files up to 10 MB", "Turn sold names off with the For sale switch"],
  },
  namegulf: {
    site: "namegulf.com", status: "ok", min: 10,
    fees: [fee("Sale or lease", 12)],
    source: "https://namegulf.com/resources/faq/",
    steps: ["Open Domains, Add Domains", "Paste one part of up to 10 domains", "Turn on “Generate content and list instantly” to list straight away", "Press Submit and repeat for the next part"],
    rules: ["No file upload, only pasting", "Prices are set later under Manage Listing"],
  },
  gname: {
    site: "gname.com", status: "ok",
    fees: [fee("Buy now sale", 6), fee("Auction", 15, true)],
    source: "https://www.gname.com/us/news/202610071518032081.html",
    steps: ["Open Marketplace, Seller, Bulk List", "Choose the sale method", "Choose List for new names, or Modify for price changes", "Paste the text and press Next"],
    rules: ["No file upload, only pasting", "Buy It Now only works for domains held at Gname"],
  },
  fourcn: {
    site: "4.cn", status: "ok",
    fees: [fee("Domain on their landing page", 6), fee("Other sales", 8), fee("Gold member", [3, 4], true)],
    source: "https://www.4.cn/company/prices",
    steps: ["Open Domain Manage, Add domain, and paste the list or upload the .txt", "Verify each domain with a TXT record or their nameservers", "Open Sell Domains, paste the verified names and set the prices"],
    rules: ["Buy now listings need a 1,000 RMB deposit"],
    ns: ["NS1.4.CN", "NS2.4.CN"],
  },
};

const NOTES = Object.fromEntries(PRESETS.map((p) => [p.id, p.notes]));
/** Facts for a marketplace, or null for one made from the user's own template. A copy keeps its original's facts. */
export const factsFor = (p) => FACTS[p.preset || p.copyOf] || null;
/** Our own short steps are shown only while the saved notes are still ours, so the user's edits always win. */
export const ownSteps = (p) => { const id = p.preset || p.copyOf; return !!FACTS[id] && (p.notes || "") === NOTES[id]; };

const pct = (n) => String(Math.round(n * 100) / 100);
/** The seller's commission: their own rate when they gave one, otherwise the lowest to highest marketplace rate. */
export function commission(p) {
  const f = factsFor(p), mine = p.mine?.rate, min = f?.min || 0;
  if (typeof mine === "number" && mine >= 0 && mine <= 100) return { lo: mine, hi: mine, min, status: "mine", text: `${pct(mine)}%` };
  const list = (f?.fees || []).filter((x) => !x.own);
  if (!list.length) return { lo: null, hi: null, min, status: "none", text: "Not known" };
  const lo = Math.min(...list.map((x) => x.lo)), hi = Math.max(...list.map((x) => x.hi));
  return { lo, hi, min, status: f.status, text: lo === hi ? `${pct(lo)}%` : `${pct(lo)}–${pct(hi)}%` };
}
/** What is left of a sale after commission, as [lowest, highest], or null when it can't be worked out. */
export function youKeep(price, c) {
  if (c.lo == null || !(price > 0)) return null;
  const left = (r) => Math.max(0, Math.round((price - Math.max((price * r) / 100, c.min)) * 100) / 100);
  return [left(c.hi), left(c.lo)];
}
/** A web address that is safe to open, or "". Accepts "sedo.com" as well as a full link. */
export function webUrl(v) {
  const s = String(v || "").trim();
  if (!s || /\s/.test(s)) return "";
  try { const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : "https://" + s); return /^https?:$/.test(u.protocol) && u.hostname.includes(".") ? u.href : ""; } catch { return ""; }
}
