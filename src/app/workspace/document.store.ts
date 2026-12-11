import { computed, effect, signal, untracked } from '@angular/core';
import { MetadataStore, BriefStore, DeliveryStore } from './subdocument.stores';
import { withIndexedDB, withStorageSync } from '@ngrx-toolkit/core';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals';
import { DocumentContent, RemoteDocument } from './document';

export function documentStore(id: string) {
  const url = '/api/documents/' + id;
  const DraftStorage = signalStore(
    withState({ baseline: null as RemoteDocument | null, content: null as DocumentContent | null }),
    withMethods((storage) => ({
      stage(baseline: RemoteDocument | null, content: DocumentContent) {
        patchState(storage, { baseline, content });
      },
    })),
    withStorageSync({ key: 'folio.draft.v1.' + id, autoSync: false }, withIndexedDB()),
  );
  return signalStore(
    { providedIn: 'root' },
    withState({ baseline: null as RemoteDocument | null }),
    withProps(() => {
      const metadata = new MetadataStore();
      const brief = new BriefStore();
      const delivery = new DeliveryStore();
      const fields = { metadata: metadata.fields, brief: brief.fields, delivery: delivery.fields };
      return {
        metadata,
        brief,
        delivery,
        _storage: new DraftStorage(),
        content: computed(() => ({
          metadata: metadata.model(),
          brief: brief.model(),
          delivery: delivery.model(),
        })),
        invalid: computed(
          () =>
            fields.metadata().invalid() || fields.brief().invalid() || fields.delivery().invalid(),
        ),
        lastPersisted: signal<DocumentContent | null>(null),
        fields,
        ready: signal(false),
        busy: signal(false),
        error: signal(''),
        storageError: signal(''),
        writing: signal(false),
      };
    }),
    withComputed(({ baseline, content, ready, writing, lastPersisted }) => ({
      pendingStorage: computed(() => ready() && (writing() || lastPersisted() !== content())),
      dirty: computed(() => {
        const original = baseline()?.content;
        return !!original && JSON.stringify(original) !== JSON.stringify(content());
      }),
    })),
    withMethods((store) => {
      let pending = Promise.resolve();
      let generation = 0;
      function persist() {
        if (!store.pendingStorage() && !store.storageError()) return pending;
        const ticket = ++generation;
        store.writing.set(true);
        pending = pending.then(async () => {
          if (ticket !== generation) return;
          try {
            const snapshot = store.content();
            if (store.dirty()) {
              store._storage.stage(store.baseline(), snapshot);
              await store._storage.writeToStorage();
            } else await store._storage.clearStorage();
            store.lastPersisted.set(snapshot);
            store.storageError.set('');
          } catch {
            store.storageError.set(
              'Browser storage is unavailable. Keep this tab open to retain your edits.',
            );
          } finally {
            if (ticket === generation) store.writing.set(false);
          }
        });
        return pending;
      }

      function restore(remote: RemoteDocument, content = remote.content) {
        patchState(store, { baseline: remote });
        const copy = structuredClone(content);
        store.metadata.fields().reset(copy.metadata);
        store.brief.fields().reset(copy.brief);
        store.delivery.fields().reset(copy.delivery);
      }
      async function getRemote(): Promise<RemoteDocument> {
        const response = await fetch(url, { cache: 'no-store' });
        if (!response.ok) throw new Error();
        return response.json();
      }
      return {
        persist,
        async load() {
          if (store.busy() || store.ready()) return;
          store.busy.set(true);
          store.error.set('');
          try {
            await store._storage.readFromStorage();
            const baseline = store._storage.baseline();
            const draft = store._storage.content();
            if (baseline && draft) restore(baseline, draft);
            else restore(await getRemote());
            store.lastPersisted.set(store.content());
            store.ready.set(true);
          } catch {
            store.error.set(
              'Could not open this document. Check the API and browser storage, then retry.',
            );
          } finally {
            store.busy.set(false);
          }
        },
        async submit() {
          if (!store.ready() || store.busy() || !store.dirty() || store.invalid()) return;
          store.busy.set(true);
          store.error.set('');
          try {
            const response = await fetch(url, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                revision: store.baseline()?.revision,
                content: store.content(),
              }),
            });
            if (response.status === 409) {
              store.error.set(
                'The server has a newer revision. Copy any edits you want to keep, then reset to load it.',
              );
              return;
            }
            if (!response.ok) throw new Error();
            restore(await response.json());
            await persist();
          } catch {
            store.error.set('Save failed. Your draft is still available.');
          } finally {
            store.busy.set(false);
          }
        },
        async clear() {
          if (!store.ready() || store.busy()) return;
          store.busy.set(true);
          store.error.set('');
          try {
            restore(await getRemote());
            await persist();
          } catch {
            store.error.set(
              'Could not restore the server revision. Your draft is still available.',
            );
          } finally {
            store.busy.set(false);
          }
        },
      };
    }),
    withHooks((store) => ({
      onInit() {
        effect(() => {
          if (store.ready()) {
            store.content();
            untracked(() => void store.persist());
          }
        });
        void store.load();
      },
    })),
  );
}
