import { Component, inject } from '@angular/core';
import { JsonPipe } from '@angular/common';
import { WorkspaceSession } from './session';

@Component({
  imports: [JsonPipe],
  template: `<div class="sheet-head">
      <span class="section-icon" aria-hidden="true">{{ '{ }' }}</span>
      <h2>JSON preview</h2>
    </div>
    <pre tabindex="0" aria-label="Current document JSON">{{
      session.store().content() | json
    }}</pre>`,
  styles:
    'pre {margin:22px; white-space:pre-wrap; overflow-wrap:anywhere; font:14px/1.6 var(--mono)}',
})
export class Preview {
  protected readonly session = inject(WorkspaceSession);
}
