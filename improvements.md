# Improvements and Best-Practice Fixes

Findings from a review of the codebase. Tests (`npm test`: 107 passing) and typecheck pass at the time of review.

## Priority fixes

### 1. `PoiChip` creates one geocoding service and one transaction listener per chip
**Files:** `src/poi-chip.tsx:17,23-35`, `src/poi-create-popover.tsx:24-27`

- `PoiChip` unconditionally calls `createGeocodingService()` in `useState`, even though `App` always provides one shared service through `PoiPopoverProvider`. Every chip reads `localStorage`, builds a cache, and allocates throttle state.
- Every chip registers `editor.on('transaction', syncPos)`, causing O(N) `getPos()` calls/listeners across all chips on every transaction. The spec targets hundreds to thousands of POIs.
- `PoiCreatePopover` duplicates the lazy fallback-service logic with `fallbackRef` and a non-null assertion.
- Every chip also mounts a full Radix `<Popover>` (`src/poi-chip.tsx:39-101`) even while closed, and all chips consume the shared popover context. Opening or closing any POI popover therefore re-renders every chip in the document.

**Suggested fix:** These are incremental mitigations; candidate A below proposes the structural fix (a single shared edit popover) and deliberately revises the ticket 07 decision to render a Popover inside each chip NodeView.

- Extract a small `useGeocodingService(provided?)` hook that lazily creates a fallback only when no injected/context service exists.
- Derive position from the NodeView `getPos()` closure instead of subscribing to transactions. If reactive rerendering on external position shifts is needed, use TipTap v3's `ReactNodeViewRenderer(..., { trackNodeViewPosition: true })`.
- Consider mounting a single shared edit popover (keyed by the open POI position) instead of one `<Popover>` per chip, so chips stay lightweight triggers.
- Existing tests cover opening the right chip after an earlier insertion (`src/poi-edit-popover.test.tsx:104`).

### 2. Document replacement performs a duplicate full localStorage save
**File:** `src/App.tsx:110-120`, `src/App.tsx:86-96`

`replaceDocument` calls `editor.commands.setContent(docContent)` (which emits `update` by default), then calls `persist(...)` explicitly. The `update` listener persists the same document again, so every import and "Nouveau document" writes the full JSON twice.

**Suggested fix:** Give replacement side effects one owner. For example, use `setContent(docContent, { emitUpdate: false })` and explicitly drive persistence and map refresh. `MapPane` currently relies on the editor `update` event to refresh map sources (`src/components/map-pane.tsx:38-49`), so pass `documentGeneration` to `MapPane` and update the map from that effect, or centralize replacement in a single module/command.

### 3. Concurrent file imports can apply out of order
**File:** `src/App.tsx:133-160`

`handleImportFile` awaits `file.text()` without a request-generation guard. If a user selects file A (slow read) then file B (fast read), B applies first and A can later overwrite the newer document. A stale read failure can also overwrite the current import error.

**Suggested fix:** Add an import request token/ref (`const requestId = ++importRequestRef.current`), check it after every `await`, and increment it when replacing or creating a document. This mirrors the stale-response protection in `PoiPopoverForm` (`generationRef`); geocoding has no such stale-response guard today (it only deduplicates identical in-flight requests). Add a deferred `file.text()` regression test.

### 4. Synchronous blob URL revocation can cancel downloads
**File:** `src/document-download.ts:20-26`

`URL.revokeObjectURL(url)` runs immediately after `link.click()`. Some browsers may cancel the download if the blob URL disappears in the same task.

**Suggested fix:** Defer revocation (`setTimeout(() => URL.revokeObjectURL(url), 0)` or a short delay). Also add dedicated tests for filename slug generation and blob/data-URL branches.

### 5. Enter in POI search fires during IME composition
**File:** `src/poi-popover-form.tsx:117-122`

The `Enter` handler lacks `event.nativeEvent.isComposing`, so confirming a composed character triggers an unintended search.

**Suggested fix:** Return early when `event.nativeEvent.isComposing` before `preventDefault()` and `runSearch()`. Also replace `document.getElementById(\`${id}-label\`)?.focus()` (`src/poi-popover-form.tsx:89`) with a `useRef<HTMLInputElement>`.

### 6. Unstable context callback causes avoidable effect churn
**File:** `src/poi-popover-context.tsx:52-56`

`closePopover: () => setOpenKey(null)` is recreated every time `openKey` changes. `PoiCreatePopover` depends on `closePopover` in an effect (`src/poi-create-popover.tsx:39-41`), so it reruns on every popover open/close.

**Suggested fix:** Wrap `closePopover` in `useCallback(() => setOpenKey(null), [])` and include it in the memo dependencies.

### 7. Every keystroke rewrites localStorage and resends both map sources
**Files:** `src/App.tsx:74-96,104-116`, `src/components/map-pane.tsx:38-49`, `src/map-view.ts:264-273,438-447`

- The editor `update` listener persists synchronously on every transaction: `editor.getJSON()` + `JSON.stringify` + full `localStorage.setItem`. Title edits also rewrite the whole document.
- `MapPane` listens to the same `update` event, re-traverses the whole document for POIs and routes, and calls `setData()` on both GeoJSON sources even when only text changed and the GeoJSON is identical. With clustering enabled, MapLibre reprocesses the sources on every keystroke.
- This compounds with the duplicate save on document replacement (#2) and the per-chip listeners (#1), making large documents noticeably write-heavy.

**Suggested fix:**
- Debounce editor autosave updates while flushing on blur/pagehide/unmount and immediately on explicit replacements/imports. Clarify the synchronous-save contract first: `src/document-lifecycle.test.tsx:83-98` asserts `setItem` immediately after title typing, and ticket 03 says every title or editor change triggers autosave. Either keep title saves synchronous or explicitly update that test and spec wording together with the debounce change.
- In `MapView.update`, compare the newly derived feature collections with the previous ones (or derive only when POI/list structure changes) and skip `setData`/`fit` work when unchanged. Consider scheduling map updates outside the keyboard transaction path.

### 8. Enter in the search-service URL field submits the POI form
**File:** `src/poi-popover-form.tsx:107-142`

The search input intercepts `Enter`, but the URL input inside the collapsible settings section does not. Pressing `Enter` while editing the URL triggers the form's `onSubmit`, which can insert or update a POI accidentally (same class of bug as the already-fixed search-field submit).

**Suggested fix:** Handle `Enter` in the URL input (prevent default and blur/commit the URL), or move the settings section outside the `<form>`. Add a regression test that typing Enter in the URL field does not call `onSubmit`.

### 9. Geocoding requests have no timeout or cancellation
**File:** `src/geocoding.ts:102-134`

`search()` awaits `fetchImpl` indefinitely and never aborts. A hanging service leaves the UI on « Recherche en cours… » forever; closing the popover or starting another search does not cancel the request (stale responses are only ignored in the component). The in-flight request map keeps the pending promise alive until the fetch settles.

**Suggested fix:** Use an `AbortController` with a request timeout, and expose cancellation or abort on unmount/supersession. Because identical concurrent searches share one in-flight promise (`inFlightRequests`; `src/geocoding.test.ts:80`), one caller's unmount/supersession must not abort a request another caller still awaits: use caller-level suppression or reference-counted cancellation, while the timeout applies to the shared request. Return a dedicated timeout/abort outcome message and keep the existing cache/throttle behavior. Add a geocoding-level fake-fetch test covering timeout and abort; component-level stale-response suppression is already tested in `src/poi-popover.test.tsx:173`.

### 10. Map popups stay stale and post-load map errors are ignored
**Files:** `src/map-view.ts:307-323,325-330,438-447`

- `handlePoiClick` stores only the popup instance; a document update that edits or deletes that POI leaves the open popup showing old label/coordinates.
- `handleError` only calls `onLoadError` while `!loaded`. A style that loads but whose tiles/sources later fail emits errors that are silently swallowed.

**Suggested fix:** Close (or refresh) the active popup when the underlying POI update removes/changes it, or key popup content by POI identity/attributes. POI nodes have no stable identity and duplicate POIs are independent, so define the policy explicitly: e.g. retain the clicked feature snapshot and close/refresh when the updated derived collection no longer contains a matching feature (accepting that duplicates at identical attributes are indistinguishable), or track the clicked POI by document position where feasible. After load, report source/tile failures through a separate non-fatal status or retry/error callback so the UI can surface degraded context without breaking editing.

## Architectural deepening candidates (architecture review comparison)

These candidates come from an architecture review of the recent React/TipTap work. The table maps them to the findings elsewhere in this document; details follow.

| Candidate | Already covered elsewhere | New in the review |
| --- | --- | --- |
| A. POI editing session (Strong) | #1 per-chip service/listener/popover, #6 callback churn, `document-lifecycle-context` cleanup | `window` CustomEvent seam, raw position as identity, duplicated focus policy, tests only through full `App` |
| B. Document schema single source (Worth exploring) | Design note that `document-file.ts` is deep | Allowed shape is duplicated between `editor.ts`/`poi.ts` and the import whitelist |
| C. Open document module (Worth exploring) | #2 duplicate save, #3 import races, #7 write-heavy updates | No interface owns lifecycle rules; handlers only testable through full `App`; duplicated editor subscriptions |
| D. Search endpoint owner (Worth exploring) | #9 timeout/abort, URL-per-keystroke observation | Mutable `getBaseUrl`/`setBaseUrl` interface with two owners; validation after persistence |
| E. Itinéraires domain module (Worth exploring) | Nothing | GLOSSARY vocabulary names no module; route rules live only inside GeoJSON construction |

### A. Deepen the POI editing session (Strong)

**Files:** `src/poi-popover-context.tsx`, `src/poi-create-popover.tsx`, `src/poi-chip.tsx`, `src/poi.ts:86-101`, `src/poi-edit-event.ts`, `src/poi-transactions.ts`, `src/poi-popover-focus.ts`, `src/document-lifecycle-context.ts`, `src/App.tsx`, `src/components/tiptap-templates/simple/simple-editor.tsx`

- **Problem:** "which POI popover is open and at which position" is smeared across five mechanisms: `openKey` (`'create' | 'edit:${pos}'`) in `PoiPopoverProvider`, `positionRef` in `PoiCreatePopover`, per-chip `pos` state, a `window` CustomEvent fired by `PoiNode`'s Enter shortcut and consumed by the provider, and a `documentGeneration` prop reset (plus an unused lifecycle context with no readers). Focus return is duplicated in both popovers through the shallow, untested `poi-popover-focus.ts` (DOM query `input[type="search"]`), and geocoding precedence differs between callers (`injected ?? context ?? fallback` vs `context ?? fallback`). Tests for create, edit and abandon must mount the whole `App`.
- **Solution:** one POI editing session module owning the open target (create at a captured position, or edit a node position), position resolution, isolated transactions, focus policy and the shared geocoding adapter; chips, toolbar button and `PoiNode` only trigger it. A single shared edit popover keyed by the open target also resolves the per-chip Radix `<Popover>` from #1.
- **Relation to fixes above:** merges #1, #6 and the `document-lifecycle-context` cleanup into one structural fix instead of adding `useGeocodingService` and `useCallback` band-aids. Keep the spec constraints: creation remembers the cursor position, edit resolves node position through the ProseMirror view API, and transactions stay history-isolated. This deliberately revises the ticket 07 / main spec implementation decision that the edit Popover be rendered inside each chip NodeView with the chip as `PopoverTrigger`; preserve observable anchoring and focus behavior, or record an ADR for the revised decision.
- **Note on `poi-transactions.ts`:** its three functions repeat the same ~25-line transaction envelope (guard, `closeHistory`, mutate, selection, dispatch, second `closeHistory`, focus) and expose raw ProseMirror positions. The session can absorb them, or they can become TipTap commands on `PoiNode`; either keeps POI mutation invariants in one module.

### B. One schema for the document exchange contract (Worth exploring)

**Files:** `src/document-file.ts`, `src/editor.ts`, `src/poi.ts`, `src/document-file.test.ts`, `src/editor-schema.test.ts`

- **Problem:** the allowed document shape is declared twice: TipTap extensions in `editor.ts`/`poi.ts`, and a hand-written whitelist plus ten near-identical validator functions in `document-file.ts` (a shared `findUnknownKey` called for each node/attribute shape). Every node or attribute change touches both, and `editor-schema.test.ts` checks schema names/marks and a few round-trip cases but still relies on hand-maintained whitelists for node names and marks. The spec names this coherence as the main vigilance point.
- **Solution:** describe allowed nodes, attributes and marks once in a document schema module; derive import validation from it and keep editor extensions aligned with the same description.
- **Relation to fixes above:** refines the "Deep by interface, with leaking seams" observation below: its interface stays `parse · serialize · isDirty`, while its duplicated policy moves behind one schema.

### C. Give the open document a module (Worth exploring)

**Files:** `src/App.tsx`, `src/components/document-bar.tsx`, `src/document-lifecycle-context.ts`, `src/document-file.ts`, `src/document-storage.ts`, `src/document-download.ts`, `src/document-lifecycle.test.tsx`

- **Problem:** the lifecycle of the open document is eight callbacks/refs inside `App`: persist on update, persist on title, dirty check and confirm, read import file, parse + replace + clear history, export snapshot, bump generation. Confirmation timing, dirty semantics depending on a mirrored `titleRef`, duplicate saves on replacement (#2), stale imports (#3), write-heavy updates (#7) and history clearing live only in those closures and can only be tested by mounting the full `App` with real TipTap. `titleRef`/`persistRef`/`mountedRef` ref dances and separate `editor.on('update')` subscriptions in `App` and `MapPane` come from the same locality gap; `clearEditorHistory` is a low-level TipTap escape hatch reached from `App`.
- **Solution:** deepen into an open-document module whose small interface owns title, replace, import, export and warnings; `App` becomes composition, and one editor-changed signal fans out to persistence and map.
- **Relation to fixes above:** shared structural cause behind #2, #3 and #7; preserves the ticket 03 contract of injectable storage/confirm and pure file/storage modules, and exposes replacement reset to the POI editing session (candidate A).

### D. Give the search endpoint one owner (Worth exploring)

**Files:** `src/geocoding.ts`, `src/geocoding/url.ts`, `src/poi-popover-form.tsx`, `src/App.tsx`, `src/poi-chip.tsx`, `src/poi-create-popover.tsx`

- **Problem:** the geocoding module exposes mutable `getBaseUrl`/`setBaseUrl`; `PoiPopoverForm` keeps a second copy and calls `setBaseUrl` on every keystroke, persisting partial or abandoned URLs before validation, while URL normalization only happens later inside `createGeocodingRequestTarget`. `url.ts` also owns storage load/persist, which is not URL logic. The geocoding module is constructed in three places with different precedence (#1).
- **Solution:** make search take the endpoint explicitly and validate before persisting, so the form owns the draft and the geocoding module owns cache, throttle and persistence behind a smaller interface; construct it at one seam.
- **Relation to fixes above:** explains the "settings URL persistence happens on every keystroke" observation and complements #9's timeout/cancellation work without changing the public search behaviour.

### E. A module named after Itinéraire, Étape and POI orphelin (Worth exploring)

**Files:** `src/map-data.ts`, `src/document-traversal.ts`, `src/map-view.ts`, `src/coordinates.ts`, `src/map-data.test.ts`, `e2e/carte.spec.ts`, `GLOSSARY.md`

- **Problem:** `GLOSSARY.md` defines POI, Étape, Itinéraire and POI orphelin. POI has modules of its own (`poi.ts` and friends), but no module is named after or owns the Itinéraire / Étape / POI orphelin semantics. The rule "a bullet list is an Itinéraire, reading order gives Étapes, POIs outside lists are orphelins, invalid coordinates split the route" exists only as GeoJSON-shaping control flow in `deriveRouteFeatureCollection` (`map-data.ts:104-149`). `document-traversal.ts` is a generic walker with a single consumer; `map-view.ts` also uses `POI sans libellé` as its popup fallback while the chip and `poi-label.ts` use `POI`.
- **Solution:** deepen into an Itinéraires module whose interface speaks the glossary (extract itineraries, ordered étapes, orphan POIs); `map-data.ts` becomes a projection adapter to GeoJSON for the map.
- **Relation to fixes above:** not covered by any priority fix; keeps ticket 04's list-based route rule intact and gives domain rule changes a test surface that does not need GeoJSON shapes.

## Cleanup / dead code

- **`src/document-lifecycle-context.ts` is unused.** Nothing calls `useDocumentLifecycle`; `App` and `SimpleEditor` both mount redundant providers, while `PoiPopoverProvider` already receives `documentGeneration` directly. Delete the module and providers (`src/App.tsx:13,171-207`, `src/components/tiptap-templates/simple/simple-editor.tsx:16,49-100`).
- **`formatPoiText` in `src/poi.ts:19-21` is dead code** — exported but never imported; it only wraps `formatPoiLabel`.
- **Remove unused npm dependencies** from `package.json`: `@base-ui/react`, `class-variance-authority`, `lodash.throttle`, `@types/lodash.throttle`, `react-hotkeys-hook`. No imports exist in the repo.
- **`use-tiptap-editor.ts` contains a dead multi-page path** (`src/hooks/use-tiptap-editor.ts:5-10,20-51`). The app never registers the TipTap pages extension (`src/editor.ts:33-46`), so `getActivePageEditor` always returns `null`; the `storageEditor` state/effects add complexity without benefit.
- **`event-listeners.ts` uses `any[]`** in `EmitterLike` (`src/event-listeners.ts:2-3`); it is the only explicit `any` remaining in app-owned code outside the copied TipTap template components (`src/components/tiptap-ui-primitive/tooltip/tooltip.tsx:171,173` also uses `any`). It is also a generic 64-line registry with a single caller (`map-view.ts:220`); consider inlining it with a local cleanup list unless a second emitter appears.
- **`poi-popover-focus.ts` is a shallow, untested seam.** The 12-line helper queries `input[type="search"]` inside the popover and is called identically from both popovers, which also duplicate their open/close auto-focus callbacks. Fold into candidate A.
- **Map popup fallback label diverges from the domain label.** `buildPoiPopupContent` (`src/map-view.ts:171-185`) uses `POI sans libellé`, while chips and `poi-label.ts` use `POI`; reuse `formatPoiLabel` or align the fallback (see candidate E).
- **Bundle size:** the production build emits a ~1.8 MB JS chunk (~515 KB gzip) plus a ~507 KB MapLibre worker, and Vite warns about chunks over 500 kB. `maplibre-gl` is only needed by the map pane; loading `MapPane` (and its MapLibre/CSS imports) via dynamic `import()` or `React.lazy` would speed up first paint of the editor on slow connections.
- **No lint/format script:** the repo mixes two styles (template files without semicolons/double quotes vs app files with semicolons/single quotes). Adding ESLint/Prettier (or Biome) with a check script would prevent drift and catch stale imports/unused code automatically.
- **Declared fonts are never loaded:** `src/components/tiptap-templates/simple/simple-editor.scss:7,40` references `Inter` and `DM Sans` (while `src/style.css:6` uses `system-ui`), but `index.html` loads neither; the UI silently falls back to system fonts. Either self-host/import them or remove the dead family declarations.
- **Validation errors are not tied to POI fields:** `src/poi-popover-form.tsx:94-103,201-205` shows a global `role="alert"` but does not set `aria-invalid`/`aria-describedby` on the Latitude/Longitude inputs, making it harder for assistive tech to identify which field failed.
- **Minor polish:** punctuation in `src/document-storage.ts:47` (`(${parsed.error}) Un document...` is missing a period after the parenthesis) can be fixed while touching that file.

## Design observations (codebase-design lens)

- **Deep by interface, with leaking seams:** `document-file.ts`, `geocoding.ts`, and `map-view.ts` expose small interfaces over substantial behavior with good test seams. Their hidden duplication is covered in candidates B and D and in the map observation below. `poi-transactions.ts` is more debatable: its three functions clone one transaction envelope and take raw ProseMirror positions; folding them into the POI editing session (candidate A) or TipTap commands on `PoiNode` concentrates history/cursor/focus invariants in one module.
- **`document-lifecycle-context.ts` fails the deletion test:** deleting it removes complexity rather than duplicating it.
- **`PoiChip` reaches too far into editor/geocoding concerns:** a fallback-service hook and NodeView-native position tracking would improve locality, but candidate A's single shared edit popover is the deeper fix.
- **Map runtime seam is broad and test fakes are duplicated:** `map-view.ts` hides a three-method `MapView` interface behind the 10-member (12 overload declarations) `MapInstanceLike` and friends. Fakes live in four test files: `src/test/fake-map.ts` only offers an inert `noopMapFactory`; `src/app-map.test.tsx` and `src/map-view.test.ts` each re-implement a full fake (the latter also mocks `maplibre-gl`); and `src/poi-edit-popover.test.tsx` has a small inline fake. Extract pure layer/source specs and popup content so changes do not require updating all these fakes; keep the E2E `dataset` status hooks required by ticket 04.
- **The Itinéraires rules have no module of their own:** see candidate E; `GLOSSARY.md` names the concepts, but only GeoJSON construction does.
- **`geocoding/cache.ts` persistent cache is unbounded** (`src/geocoding/cache.ts:98-145`). Entries persist until TTL expiry, the entire cache is rewritten on each `set`, and quota errors are silently ignored. Consider a max-entry/LRU policy and pruning expired entries at load.
- **Settings URL persistence happens on every keystroke** (`src/poi-popover-form.tsx:137-141` calls `setBaseUrl` in `onChange`), writing `localStorage` and invalidating searches per character, including invalid partial URLs replayed after reload. Persist on blur/search or after validation.
- **Accessibility hardening for POI chips:** `PoiChip` uses `PopoverTrigger asChild` around a non-focusable `NodeViewWrapper as="span"` (`src/poi-chip.tsx:49-59`). Keyboard opening works via ProseMirror `NodeSelection` + `Enter` (`src/poi.ts:86-101`), but the chip lacks an explicit button role/accessible name for assistive technology.

## Suggested regression tests

1. (#3) Two overlapping imports with deferred `file.text()`: the older resolution is ignored.
2. (#4) Deferred `revokeObjectURL` after an export click.
3. (#5) Enter during IME composition does not run search.
4. (#2) Importing/replacing a document updates the map and saves exactly once.
5. (#4) Unit tests for `documentFileName` slugging and `downloadDocumentFile` blob/data-URL branches.
6. (#8) Enter in the POI search-service URL field does not submit/insert or modify the POI.
7. (#7) Text-only edits that leave derived POIs/routes unchanged do not call `setData` again on map sources.
8. (#9) A hanging geocoding request times out/aborts without one caller's unmount cancelling another caller's shared request; late component responses remain ignored (existing coverage in `src/poi-popover.test.tsx:173`).
9. (#10) Deleting or editing the POI behind an open map popup closes/refreshes the popup; post-load source errors surface through the map error path.
10. (#7) Autosave coalesces rapid edits and flushes the latest document on `pagehide`/unmount.
11. (A) POI editing session: create and edit share one open target; inserting text before a chip still opens the right node; replacing the document closes and resets it; each action stays history-isolated.
12. (B) Schema coherence: every editor/toolbar action produces a document accepted by `parseDocumentFile`, and any node, attribute or mark outside the shared schema is rejected.
13. (E) Itinéraires module API: separate bullet lists yield independent Itinéraires, mixed text/POIs preserve Étape order, invalid coordinates split the route, and POIs outside lists stay orphelins. (The GeoJSON behavior is already covered in `src/map-data.test.ts:175-391`; target the new domain interface rather than duplicating GeoJSON assertions.)
14. (D) Search endpoint: typing a partial or invalid URL neither persists it nor invalidates cached results; a valid endpoint is saved only on commit or search.
