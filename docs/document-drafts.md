# Implementing multi-page document drafts in Angular

Choose the unit of Save first. If a single API request saves a project brief, its owner, and its delivery plan under one revision, treat all three as **one document**. Give each editable section its own Signal Store and Signal Form. Give the document manager responsibility for loading, local persistence, validation across sections, Save, and Reset. An editor page can then use whichever fields its workflow needs.

This guide uses the versions installed in this repository: Angular core, forms, and router **22.3.3**, `@ngrx/signals` **22.0.1**, `@ngrx-toolkit/core` **22.0.1**, and TypeScript **6.0.3**. Signal Forms comes from the `@angular/forms/signals` entry point. To run the reference implementation with its locked dependencies, use `pnpm install --frozen-lockfile` followed by `pnpm start`.

## 1. Define the document and its save contract

Start with plain JSON types. In the example, `DocumentContent` contains `metadata`, `brief`, and `delivery`. Each milestone in `delivery.milestones` has an ID, a label, and a list of tasks. Each task has its own ID, label, and completion flag. Assign IDs when adding rows so they survive renames, deletions of adjacent rows, and reloads. [Document types](../src/app/workspace/document.ts)

Define the following contract with your backend before wiring up the editor.

| Operation | Contract |
| --- | --- |
| Open or Reset | GET the document by ID. Return its content and revision. |
| Save | PUT the entire edited content and the revision on which the draft was based. Validate the payload and commit the revision check and update atomically. |
| Save succeeds | Return the accepted content and new revision, including any server-side normalization. |
| Revision conflict | Return a conflict response. The example uses HTTP 409. Keep the local draft available for recovery. |

Keep two values distinct in the client. The **baseline** is the server response the user started from. The **working content** is what the user sees, including incomplete edits. A restored draft needs both. Fetching a new revision and attaching it to old edits would defeat the server's conflict check. [Demo API](../server/dev.mjs)

## 2. Give each subdocument one writable model

Create one NgRx store type per section. The following factory uses the same writable signal for form edits and for the store's linked state. Supply a factory for the initial value so each open document gets its own arrays and nested objects.

```ts
import { signal } from '@angular/core';
import { form, type Schema } from '@angular/forms/signals';
import { signalStore, withLinkedState, withProps } from '@ngrx/signals';

function subdocumentStore<T>(initial: () => T, rules: Schema<T>) {
  return signalStore(
    withProps(() => {
      const model = signal(initial());
      return { model, fields: form(model, rules) };
    }),
    withLinkedState(({ model }) => ({ content: model })),
  );
}
```

Pass a typed schema to each store. For delivery, `applyEach(path.milestones, ...)` defines validation for every milestone. Inside that callback, use `applyEach(milestone.tasks, ...)` for the tasks. Adding a row then brings it under the same validation rules as the existing rows. Keep form errors available on each field so an editor can associate the error message with its input. [Complete store definitions and schemas](../src/app/workspace/subdocument.stores.ts)

## 3. Compose the document manager

Create the three store instances inside the manager's `withProps` factory, in Angular's injection context. Each open document gets its own manager and child instances. Expose a map of field trees for editor bindings and a computed value for persistence and submission. This excerpt belongs inside `withProps`.

```ts
const metadata = new MetadataStore();
const brief = new BriefStore();
const delivery = new DeliveryStore();

const fields = { metadata: metadata.fields, brief: brief.fields, delivery: delivery.fields };
const content = computed(() => ({
  metadata: metadata.model(),
  brief: brief.model(),
  delivery: delivery.model(),
}));
const invalid = computed(() =>
  fields.metadata().invalid() || fields.brief().invalid() || fields.delivery().invalid()
);
```

Keep rules involving multiple sections in the manager. For example, if a publication milestone requires a named owner, check the delivery and metadata values together and include that result in Save eligibility. For asynchronous validators, also wait for validation to finish before enabling submission.

Track document dirtiness by comparing working content to the baseline. This lets a user undo an edit by typing the original value. The prototype compares serialized JSON for its small, consistently shaped documents. If documents grow large, measure the cost per keystroke and consider comparing changed sections individually. [Document manager](../src/app/workspace/document.store.ts)

## 4. Persist one snapshot per document

Keep the serializable record small in scope: `{ baseline, content }`. Form objects, request status, and field interaction flags belong in memory. Configure an internal storage store with manual synchronization:

```ts
withStorageSync(
  { key: 'folio.draft.v1.' + id, autoSync: false },
  withIndexedDB(),
)
```

Scope the key to the resource identity. In an application where users or tenants can switch on the same origin, include their identity in that key and in the in-memory manager lookup.

1. **Open.** Await `readFromStorage()` before enabling editing. If the record contains a draft, restore the saved baseline and distribute the working content to the child forms. Otherwise fetch the server document and initialize the forms from it.
2. **Edit.** Once ready, observe the combined content in an Angular effect. Stage the baseline and current content and call `writeToStorage()`. Persist invalid edits too. When the working content matches the baseline, call `clearStorage()`.
3. **Order writes and deletes.** Route both through one promise queue per document. The reference manager uses a generation counter to skip superseded queued work. This prevents a slow write from recreating a draft after Save or Reset.
4. **Report durability.** Record the last persisted snapshot only after the operation succeeds. If storage fails, keep the working content in memory, show the error, and allow retry. A browser shutdown during a pending write can still lose the latest edit.

Separate tabs on the same origin share the same key. The prototype assumes one editing tab per document. If simultaneous editing is a product requirement, define how tabs coordinate or keep separate local drafts. Server revision checks protect submissions but cannot recover an overwritten IndexedDB entry. [Persistence queue and hydration](../src/app/workspace/document.store.ts)

## 5. Bind routed pages to the shared fields

Put the document identity in a parent route such as `/documents/:id`. Put Brief, Delivery, and Preview in lazy-loaded child routes. Provide the workspace session on their common parent. It selects a manager by document ID and exposes its fields as a computed signal. The following bindings can live side by side in the same editor. Import `FormField` from `@angular/forms/signals` in the standalone component.

```html
<label for="owner">Owner</label>
<input id="owner" [formField]="fields().metadata.team.owner" />

<label for="audience">Primary audience</label>
<input id="audience" [formField]="fields().brief.audience.primary" />
```

Another page can bind the same owner field directly. For arrays, iterate the form's row field trees, track the row field, and bind to its children. The delivery editor adds and removes items through immutable updates to the array field's value. It moves focus to the new input after insertion and back to the Add button after removal. [Delivery template](../src/app/workspace/delivery.html) · [Array operations](../src/app/workspace/delivery.ts)

The demo predefines three documents and injects their managers eagerly. For an API-backed catalogue, resolve the route ID and create managers on demand. Keep a stable manager instance while navigating between a document's pages. Calling `documentStore(id)` repeatedly creates distinct store types even for the same ID. If you evict an inactive manager, finish its pending persistence first and tie its effects to an injector you can destroy. [Route configuration](../src/app/app.routes.ts) · [Session lookup](../src/app/workspace/session.ts)

## 6. Implement global Save and Reset

Put both commands on the manager so toolbar buttons and keyboard shortcuts follow the same path.

- **Save:** check readiness, dirtiness, validation across all sections, and whether a request is in flight. Submit the combined JSON and the baseline revision. While it runs, disable edits across the document. On success, make the returned server document the baseline, reset each child form with its accepted section, and clear the local snapshot through the persistence queue.
- **Reset:** fetch the current server version first. Only after a successful response should the manager replace the baseline, reset all child forms, and clear the draft. A failed fetch leaves the draft intact.
- **Failure:** on a rejected save, keep the baseline revision and working content. On a conflict, explain how to recover the edits before resetting. If the remote save succeeds but IndexedDB cleanup fails, offer a local storage retry without resubmitting the remote change.

Keep Save eligibility visible on every page. If a task on Delivery prevents saving from Brief, provide a link to Delivery and put the specific error beside the task. [Workspace toolbar and error links](../src/app/workspace/workspace.html)

## Verify the integration

Run `pnpm test --watch=false` and `pnpm build`. The store tests use `fake-indexeddb` **6.2.9** and the routed editor test uses Angular's `RouterTestingHarness`. Adapt these checks to your resource:

- Edit a shared field on one page, navigate to another, and confirm the same value appears.
- Add an incomplete nested row, reload, and confirm it survives and blocks Save from another page.
- Edit two documents and verify that saving or resetting one leaves the other's draft intact.
- Change two sections, Save once, and verify the submitted content, revision, accepted baseline, and local cleanup.
- Simulate a conflict, a failed reset, and a storage write failure. Verify that working edits remain available and that retry targets the failed operation.

[Store tests](../src/app/workspace/document.store.spec.ts) · [Routed editor test](../src/app/workspace/workspace.spec.ts)
