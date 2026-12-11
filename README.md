# Folio draft workspace

Run `pnpm install` and `pnpm start`, then open http://localhost:4200. The start script runs Angular and the document API together. Angular forwards `/api` requests to the loopback API on port 4317. Use `pnpm build` for the frontend production bundle and `pnpm test --watch=false` for unit tests.

For a step-by-step guide to using this pattern in another application, see [Implementing multi-page document drafts in Angular](docs/document-drafts.md).

## Try a multi-page edit

Open **Release plan** and change the owner on **Brief**. Switch to **Delivery** to see the same owner. Add a milestone, add a task inside it, and reload on the Delivery page. **JSON preview** shows the edited owner and task together. **Save changes** submits the entire file from any page. **Reset** on any page restores the latest server version of the whole file.

| Page | Fields bound to the shared form |
| --- | --- |
| Brief | `metadata.title`, `metadata.team.owner`, `brief.audience.primary`, `brief.summary`, `brief.body` |
| Delivery | `metadata.team.owner`, `brief.audience.primary`, `delivery.milestones[].label`, `delivery.milestones[].tasks[].{label, done}` |
| JSON preview | The entire current document |

Each editor has its own bookmarkable URL under `/documents/:id/`. A workspace-scoped session selects the document store from the route. Each document manager creates separate metadata, brief, and delivery Signal Stores. Each subdocument owns its editable state and Signal Form, including validation for dynamically added rows. Lazy-loaded editors bind to fields from any of the three stores. The manager combines their values and validation for preview and Save, and restores all three on Reset. IndexedDB stores one snapshot per document so edits across sections share a revision. An invalid field on a different page still blocks Save, with a link back to its editor. Milestones and tasks have persistent IDs.

## Draft lifecycle

1. **Open a document.** Each entry in the file index has a separate NgRx Signal Store and a versioned IndexedDB key. On startup the store restores the draft and its original server revision if present. Otherwise it fetches the JSON document.
2. **Edit.** Angular Signal Forms binds to the store's writable content signal. Required fields, whitespace validation, and length limits run as you type. Invalid intermediate values are also persisted, so you can switch files or reload and continue editing. JSON preview shows the current form value.
3. **Save changes.** The button and Ctrl/Cmd+S submit the entire valid document with its base revision. The API validates the content, checks the revision, and atomically replaces the server file. A successful response becomes the new baseline and clears the local draft. A network error or revision conflict retains the edits.
4. **Reset.** Reset fetches the latest server document, replaces the form, and removes that file's draft. A failed reset keeps local edits. Manually returning all fields to their original values also clears the draft.

The store in `src/app/workspace/document.store.ts` uses NgRx Toolkit's `withStorageSync` with `withIndexedDB`. It explicitly sequences hydration, writes, and deletion. Browser storage errors surface in the editor with a retry action.

The demo API in `server/dev.mjs` starts with three documents from `server/seed.json`. Saves survive server restarts in the ignored `.draft-data/` directory. The API is intended for local development. Drafts are scoped to this browser origin. Concurrent tabs editing the same document share one local draft key, so use one editing tab per document. The server independently checks revisions to prevent stale submissions from overwriting newer saves.
