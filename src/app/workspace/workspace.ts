import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { WorkspaceSession } from './session';

@Component({
  selector: 'app-workspace',
  providers: [WorkspaceSession],
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './workspace.html',
  styleUrl: './workspace.css',
  host: {
    '(window:keydown)': 'shortcut($event)',
    '(window:beforeunload)': 'guardPendingWrites($event)',
  },
})
export class Workspace {
  protected readonly session = inject(WorkspaceSession);
  protected readonly store = this.session.store;
  protected readonly active = this.session.active;
  protected readonly documents = this.session.documents;
  protected guardPendingWrites(event: BeforeUnloadEvent) {
    if (this.documents.some((doc) => doc.store.pendingStorage())) event.preventDefault();
  }

  protected shortcut(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      void this.store().submit();
    }
  }
}
