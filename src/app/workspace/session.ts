import { computed, inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { files } from './document';
import { documentStore } from './document.store';

const documents = files.map((file) => ({ ...file, Store: documentStore(file.id) }));

@Injectable()
export class WorkspaceSession {
  readonly documents = documents.map(({ Store, ...file }) => ({ ...file, store: inject(Store) }));
  private readonly params = toSignal(inject(ActivatedRoute).paramMap, { requireSync: true });
  readonly active = computed(() =>
    this.documents.find((file) => file.id === this.params().get('id'))!,
  );
  readonly store = computed(() => this.active().store);
  readonly fields = computed(() => this.store().fields);
}
