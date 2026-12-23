# Domain Listing Builder

One master list of your domains and prices, turned into each marketplace's own bulk upload file.

Every marketplace wants a different file: Afternic a 12-column CSV saved from its workbook, Sedo its own Excel importer, Atom a two-column CSV with no header, Saw.com a CSV that keeps its `#` instruction lines. This app learns each template once, then writes all of them from the same list with one click.

## What it does

- **Domains** (opens first): one spreadsheet-style grid. Edit in place, paste cells from Excel or Google Sheets (pasting past the last row adds domains), sort, filter from each column's funnel, show or hide columns, tick rows to edit many at once, Ctrl+Z to undo. The Check column says what a marketplace would refuse. The panel icon opens everything about one domain, with prices and rules per marketplace. **Import or paste** reads a CSV or Excel file or a pasted list, matches its columns, and never deletes anything.
- **Marketplaces**: one list to compare them, with search. Each shows its website, commission and what you keep from a sale price you type; open a row for every fee with its source, the upload steps, rules and nameservers, and boxes for your own rate, upload page and note. Rates live in `js/core/facts.js` (checked 23 Dec 2026; "To confirm" and "Not known" are shown as such, never guessed). Twenty-three ready-made presets, built from the marketplaces' own template files:

  | Preset | File it makes | Notes |
  |---|---|---|
  | Afternic | CSV from the v4 bulk upload workbook | Prices in USD. Choose **Update** on upload, never Replace. Takes listings off sale with `Hidden = Y`. |
  | Sedo | The Domain Importer workbook, filled in (.xlsx) | Choose **Import** in the Bulk Uploader, never Sync. Takes listings off sale with `Action Type = DELETE`. |
  | Atom | CSV, no header: domain, price | Atom reviews new listings. |
  | Saw.com | CSV saved from the .xltx, with its `#` lines | BIN stays empty for offer-only names. Off sale: `Sale Setting = Not for sale`. |
  | Deqo | Portfolio import CSV | Sends every domain (Own / Sold / Dropped). USD only, Buy Now Price at least $95, tags joined with `;`. No Notes column: each Deqo import adds notes again. Leave Estimated Value Source on None unless you want an appraisal saved. |
  | PerfectDomains | CSV: domain, desired price, min offer | `#` header kept, LF line endings. |
  | Daaz | CSV with price, min offer, currency, category | Currency in lower case. |
  | DomainAgents | CSV, no header: domain, Buy It Now price (USD) | Name alone when there is no price. Portfolio and default minimum offer are chosen on the upload page. |
  | Spaceship | SellerHub import CSV: offer minimum, buy now, LTO period, downpayment %, sale page | LTO Period only for lease-to-own domains. For Sale Page `on` (change under Columns). LF, no line break at the end. |
  | Unstoppable Domains | Bulk listing CSV (List via CSV) | Domain in lower case, Display Name with capitals; Offers Enabled from the sale type; LTO Term only for lease-to-own domains. Off sale: `For Sale = no`. |
  | NameGulf | Text to paste: one domain per line, batches of 10 | No file upload on NameGulf: copy each batch into Add Domains. Pricing is set on the page or under Manage Listing. |
  | Gname | Text to paste: `Domain|Price|Description`, up to 2,000 a time | Bulk List paste box. Name alone when there is no price. Buy It Now only for domains held at Gname. |
  | 4.cn | Text to paste, or the .txt file: one domain per line | Add domain (paste or TXT upload), verify ownership (TXT record or NS1/NS2.4.CN), then Sell Domains. |
  | Nameshift | Import CSV (domain, currency, buy_now, min_offer, lease before own, display name, action) | `action = upsert`; take-off rows `action = delete`. Domain in lower case, custom_display_name with capitals. Rent left empty. |
  | DNX | CSV: Domain, Asking Price, Reserve Price, Min Offer | Header row; DNX asks you to pick each column on upload. Reserve Price = floor. Add manually there takes names only. |
  | Above.com | Domain-Upload-Template CSV, every cell in quotes, LF | Reserve = floor; Bin Active Y when there's a buy now price; Adult Based Domain N; Paid, Acquired Date, Authcode empty (Above may overwrite saved values: test one name). New names: Add New Domains; price changes: Update Existing Domains > Only Update Domain Datapoints. Above's own export imports into the master list. |
  | NameClub | Other Registrars import workbook (.xlsx) filled in place | Leaves out names whose Registrar contains Dynadot (they show in NameClub's Dynadot tab already); Currency (USD default), Buy Now Price for buy-now names, Enable Offers Yes unless Buy now, Minimum Offer when offers are on, Description, For-Sale Lander No. Names need NameClub's ownership check. |
  | BrandStore | CSV, no header, `;` between fields: domain;minOffer;buyItNowPrice (USD), LF | Min offer 100 to 1,000,000 and buy it now 100 to 10,000,000 are checked (warning). Min offer only for offer names, buy it now only for buy-now names. Taken from BrandStore's import dialog, 22 Dec 2026. |
  | Fruits | Import CSV: domain, price, currency, net/gross, comment | Price `0` for names without a buy now price (Fruits reads 0 as "takes offers"). Pricing empty = account setting. |
  | Aftermarket.com | Domainio bulk import CSV (26 columns) | Listing columns only: price, floor, Allow Offers (1/0), min offer, installments, currency, Groups (`|` between names), description. Everything else empty. |
  | DomainEasy | Bulk upload CSV (the Domain List sheet saved as CSV) | Contact Type always filled (blank would mean Price Request, which can't go with a BIN). LTO Term 0 when lease to own is off (only 0, 12, 24, 36, 60, 80). Theme required: Minimal, change under Columns. Nameservers ns1/ns2.domaineasy.com. |
  | NamePros | Landers import CSV in NamePros' own export format (63 columns, two header rows) | Only Domain, Buy now, Min. offer, Accept offers, Short desc., Categories and For sale are filled; every other cell stays empty, which keeps that lander setting (writing `(inherit)` would reset it). Whole USD. Off sale: `For sale = unlisted`. |
  | Dynadot | Import Listings workbook (.xlsx), filled in place | Every for-sale domain, wherever registered: Dynadot lists domains from other registrars once they're added to the Dynadot account and verified. Prices written as text like Dynadot's sample. Descriptions without commas. Leave "Cancel existing listings not listed in the XLSX file" unticked. |

  Any other marketplace: drop its template (CSV, XLSX or XLTX) on the Marketplaces screen. The app finds the header row, the columns, the example rows and any dropdown values, guesses each column's source, and you adjust it once.
- **Column rules**: a field from your list, a fixed value (`{domain}` works), or empty, plus a format (number without separators, Y/N, yes/no, lower case and others), value translation (for example "Buy now or offer" becomes `Bin/Offer`), "only for buy now, offer or lease-to-own domains", a default for empty cells, an optional field filter per marketplace, "contains" or "doesn't contain" (for example NameClub leaves out domains whose Registrar contains Dynadot), and warnings for missing values, limits and values the template's dropdowns don't allow.
- **Text to paste**: for sites with a paste box instead of a file upload (NameGulf, Gname, 4.cn), the app writes one line per domain in the site's format, split into batches with a Copy button each, or as a .txt file.
- **Export**: a checklist with one row per marketplace: every listing, or only new and changed ones since the last file, each saved as **CSV, Excel or text** (its own format by default, with a warning when you pick another; or all at once). Search by marketplace or by domain (shows which files carry it), or filter to the files that need a look. Open a row for the domains in the file, why others were left out, what to check, and the upload steps. A preview with checks, optional "take off sale" rows where the marketplace's file supports them, and a reminder of domains that need removing by hand. Download one file or all of them as a .zip.
- **History** (a tab on Export): every file made, with the domains in it.
- **Settings**: default currency, a never-export list (personal domains), backup and restore as one JSON file.

Files are written the way each marketplace's uploader expects: the exact header text (including Saw's leading spaces), the delimiter, Windows or Unix line endings, BOM on or off, and the marketplace's own workbook for Excel output (other sheets, dropdowns and styles kept).

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # engine tests (Node 20+)
npm run typecheck  # TypeScript
npm run build      # production files in dist/
```

Nothing is loaded from other sites at run time: fonts and libraries are bundled.

## Where data is kept

- In a normal browser, including AI Studio and Cloud Run: **IndexedDB in that browser**. It stays on that device and browser, so use Settings → Download backup now and then.
- Published as a Claude artifact: the artifact's private database, so it is the same on every device.
- If the browser blocks storage, the data lives in memory only and the app says so.

`js/store.js` is the only file that knows about storage. Swapping in Firestore means adding one more backend with the same nine functions.

## Project layout

React 19, TypeScript, Tailwind 4 and [shadcn/ui](https://ui.shadcn.com) (Base UI), built with Vite. All open source (MIT and similar).

```
index.html, src/main.tsx, src/app.tsx   the frame: sidebar, pages, messages
src/pages/                              domains, marketplaces, export (with history), settings
src/components/                         side panel, import dialog, marketplace editor, pills, hover help
src/components/data-grid/, src/hooks/   the data grid (from tablecn / Dice UI, MIT), adapted: pills, header funnels
src/components/ui/                      shadcn/ui components
src/lib/workspace.ts                    the app's data: load, save, undo, backup
src/lib/exporting.ts                    formats, making and saving the files
src/index.css                           colours (light and dark) in one place
js/core/                                the engine: templates, mapping, checks, CSV and Excel writing. No UI, tested.
js/store.js, js/io.js                   storage and file saving
templates/, tools/make-presets.mjs      marketplace templates; `npm run presets` turns them into js/core/presets-data.js
tests/                                  `npm test`
```

Colour rules: blue is for actions and what is selected, green ready or for sale, amber needs a look, red an error or deleting, violet sold. A colour never stands alone: there is always an icon or a word.

To add a preset: put the template in `templates/`, add it to `tools/make-presets.mjs` and `js/core/presets-list.js`, run `npm run presets`, then `npm test`.

## Continuing in Google AI Studio


1. In AI Studio's **Build** mode, open the **+** menu in the prompt box and choose **Import from GitHub**. Pick this repository.
2. If AI Studio asks how to run it: `npm install` then `npm run dev` (Vite, port 3000).
3. Suggested first prompt:

   > This is a React + TypeScript + Tailwind app on shadcn/ui (Base UI), served by Vite. Keep js/core unchanged: it is the tested engine that reads marketplace templates and writes the upload files. Keep the design as it is. First, run it and confirm that importing a CSV, adding the Afternic preset and downloading the Export zip all work.

Useful next steps there:
- **Storage across devices**: "Add Firebase Firestore as a storage backend in js/store.js, with the same functions as the IndexedDB backend, and Google sign-in. Keep IndexedDB as the fallback."
- **Master list in Google Sheets**: "Read and write the domain list from a Google Sheet through the Workspace integration, using js/core/master.js (planImport, mergeImport, masterTable)."
- **Direct listing through APIs** (keys in AI Studio's Secrets, calls from the server side): Afternic Portfolio API, Sedo's SOAP API (DomainInsert / DomainEdit), Dynadot's `set_for_sale`.
- **Reconcile**: import each marketplace's own portfolio export (for example Deqo's "My Names" export) and show what differs from the master list.

Run `npm test` after any change to `js/core`.
