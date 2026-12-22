> **Replaced by the redesign of 22 Dec 2026 (WO-002). Nothing here is left to do.**

# Work order WO-001: Dashboard opens as a working view, with adding built in

- Issued: 21 Dec 2026, by SquadBound (owner)
- For: Google AI Studio (Build mode), working on this repository
- Branch: `main` (pull first; last commit before this order is `86a9258` plus this file)
- Size: small, UI only. No engine (`js/core/`) changes are needed.

## Why

The Dashboard is the first tab. When the list is empty it shows a blank page with one line ("Import your domains on the Domains screen first…") and a button that sends the user to another tab. The owner wants the Dashboard to always look like the Dashboard, and to add domains right there.

## What to build

### 1. Always render the full Dashboard, even with 0 domains

In `js/ui/dashboard.js`, `render()` returns early when `S().domains.size === 0`. Remove that early return. With an empty list the page must still show:

- the heading and the five numbers (all `0`);
- the filter chips (all counts `0`);
- the toolbar (search, "Fill empty min offers");
- the table with its column headers: Domain*, Min offer*, Buy now price*, Sale type, Status, Lease to own, LTO months, Check.

In place of the rows, show one full-width row (`<td colspan="8">`) that says:
**"No domains yet. Type one in the bar above, or add several at once."**
Under it, put two buttons: **Add several** and **Import a file** (see 3).

Keep the existing "Nothing to show here." text for when there ARE domains but the search/filter hides them all.

### 2. Quick-add bar: add one domain without leaving the page

Above the table, always visible (empty list or not), add a single line form:

| Field | Control | Rule |
|---|---|---|
| Domain | text input, `id="dbAddDomain"`, placeholder `example.com`, `aria-label="Domain to add"` | required |
| Min offer | number input, `inputmode="decimal"`, `id="dbAddMin"` | optional |
| Buy now price | number input, `inputmode="decimal"`, `id="dbAddPrice"` | optional |
| **Add** | button `data-act="dbAdd"` (primary style) | |

Behaviour:

- **Enter** in any of the three inputs adds, same as the button.
- Use `domainKey()` and `domainDisplay()` from `js/core/util.js`.
  - If `domainKey()` returns nothing: toast "That isn't a domain name." and keep the text so it can be fixed.
  - If the key already exists: toast "example.com is already in your list.", then scroll to and focus that row's Min offer input. Add nothing.
- Prices go through `num()` from `js/core/util.js`. A value that isn't a number shows a toast and adds nothing.
- The new record is `{ key, domain, status: "For sale", price, min, x: {}, mk: {} }`. Leave out price/min when blank, and add no other fields: the sale type stays automatic, as for imported domains.
- Save with `A.commitDomains([{ key, after: record }], "Added " + domain)` so it can be undone with the Dashboard's existing Undo (`data-act="dbUndo"`), like other edits.
- After adding:
  - clear the three inputs;
  - put focus back in the Domain input, so the next name can be typed straight away;
  - the new row is visible and highlighted for about 2 seconds (a CSS class you remove with a timer);
  - the five numbers and the chip counts update.
  - A full `render()` is fine, but focus must still end up back in `#dbAddDomain`.
- Add the actions in `init()` with `Object.assign(app.ACT, { dbAdd })`. Add the Enter key handling where `after()` already wires Enter for the grid.

### 3. Add several domains at once

- **Add several** opens the existing paste-or-file dialog. It's already registered as `data-act="importOpen"` in `js/ui/domains.js`, so a button with that attribute works from the Dashboard. The dialog's paste box reads one domain per line, with an optional price after the name (`example.com, 2500`).
- **Import a file** uses the existing `data-act="pickFile"`. That action clicks `#impFileHidden`, which exists only on the Domains screen and inside the import dialog. Either:
  - render the same hidden input on the Dashboard: `<input type="file" id="impFileHidden" accept=".csv,.txt,.xlsx,.xltx" data-chg="importFile" hidden>`; or
  - make the button open `importOpen` first.
  Either way, check that choosing a file opens the column-matching step.
- After an import from the Dashboard, the user stays on the Dashboard (the import code doesn't switch tabs today; keep it that way) and the new rows appear.
- Put an **Add several** button next to the quick-add bar too, so it's there when the list isn't empty.

### 4. Layout and look

- Use the existing Swiss style in `app.css`: Archivo, black on white, red `#e4002b` only for warnings and required marks. Use the classes that already exist (`btn`, `btn primary`, `toolbar`, `f`, `hint`, `muted`) and no new colours.
- **Phone widths (400 px):**
  - the quick-add inputs stack one per line, full width;
  - the Add button is full width;
  - the page must not scroll sideways (`document.documentElement.scrollWidth` must equal the viewport width).
- The Domain input on the quick-add bar gets focus when the Dashboard opens with an empty list (not when it has domains: then focus stays where it is).

## Do not

- Don't change anything in `js/core/` except, if truly needed, adding a helper. Don't change `js/core/presets-data.js` by hand: it's generated by `npm run presets`.
- Don't add a framework, a build step or new npm packages. Plain ES modules only.
- Don't change the storage code (`js/store.js`) or the saved data format.
- Don't remove the Domains tab or its own empty screen.
- Don't upload or send anything to any marketplace.

## Done when (acceptance checks)

1. `npm test`: all tests pass (32 today).
2. Fresh browser profile (or Settings → Delete everything): the app opens on the Dashboard. It shows the numbers at 0, the chips, the toolbar, the table headers, the empty-row message with **Add several** and **Import a file**, and the quick-add bar with focus in the Domain box.
3. Type `testone.com`, Tab, `100`, Tab, `2500`, then Enter.
   - The row appears: min 100, buy now 2500, Status "For sale", Check says "Ready".
   - The numbers show 1 for sale and 1 ready.
   - Focus is back in the Domain box.
4. Type `TestTwo.io` and press Enter with no prices. The row shows "TestTwo.io" (capitals kept) and Check says "Min offer missing (Afternic requires it)".
5. Type `testone.com` again: the "already in your list" toast shows, and nothing is added.
6. Type `not a domain`: the "That isn't a domain name." toast shows, and nothing is added.
7. Undo right after step 6 removes TestTwo.io (the last change).
8. **Add several** → paste `alpha-test.com, 900` and `beta-test.net` on two lines → Read pasted text → Import. Both appear on the Dashboard; you are still on the Dashboard.
9. **Import a file** with a CSV (`Domain,Price` header and two rows) opens the column-matching step and imports.
10. Reload the page: everything added is still there.
11. At 400 px wide: no sideways scrolling; the inputs and button are stacked.
12. No errors in the browser console during any of the above.

## Report back

When done, commit to `main` with a message starting `WO-001:` and list the checks above with pass/fail. If something in this order conflicts with the code as it is, follow the code's existing patterns and note the difference in the commit message.
