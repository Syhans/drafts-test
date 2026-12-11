import { Component, inject } from '@angular/core';
import { WorkspaceSession } from './session';
import { TextField } from './text-field';

@Component({
  imports: [TextField],
  template: `
    <div class="sheet-head">
      <span class="section-icon" aria-hidden="true">¶</span>
      <h2>Document brief</h2>
    </div>
    <fieldset [disabled]="session.store().busy()" aria-label="Document brief">
      <app-text-field name="title" label="Document title" [field]="fields().metadata.title" />
      <app-text-field name="owner" label="Owner" [field]="fields().metadata.team.owner" />
      <app-text-field
        class="wide"
        name="audience"
        label="Primary audience"
        [field]="fields().brief.audience.primary"
      />
      <app-text-field
        class="wide"
        name="summary"
        label="Summary"
        [rows]="2"
        [field]="fields().brief.summary"
      />
      <app-text-field
        class="wide"
        name="body"
        label="Content"
        [rows]="6"
        [field]="fields().brief.body"
      />
    </fieldset>
  `,
})
export class BriefEditor {
  protected readonly session = inject(WorkspaceSession);
  protected readonly fields = this.session.fields;
}
