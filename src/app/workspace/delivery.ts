import { afterNextRender, Component, DOCUMENT, inject, Injector } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';
import { limits, Milestone } from './document';
import { WorkspaceSession } from './session';
import { TextField } from './text-field';

@Component({
  imports: [TextField, FormField],
  templateUrl: './delivery.html',
  styles: `
    .milestone {
      border-top: 1px solid var(--line);
      padding-top: 16px;
    }
    .row-head,
    .task {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 12px;
    }
    h3 {
      font:
        22px Georgia,
        serif;
      margin-right: auto;
    }
    .task {
      margin-top: 16px;
      align-items: end;
    }
    .task app-text-field {
      flex: 1 1 200px;
    }
    .check {
      display: flex;
      align-items: center;
      gap: 6px;
      min-height: 44px;
      margin: 0;
    }
    button {
      padding: 8px 12px;
      border: 1px solid #939d8c;
      border-radius: 4px;
      background: #f6f7f1;
      font-size: 13px;
    }
    button:disabled {
      opacity: 0.65;
    }
    .add {
      justify-self: start;
    }
  `,
})
export class DeliveryEditor {
  protected readonly session = inject(WorkspaceSession);
  protected readonly fields = this.session.fields;
  protected readonly limits = limits;
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);

  private focusAfterEdit(id: string) {
    afterNextRender(() => this.document.getElementById(id)?.focus(), { injector: this.injector });
  }

  protected addMilestone() {
    const id = crypto.randomUUID();
    this.fields()
      .delivery.milestones()
      .value.update((rows) => [...rows, { id, label: '', tasks: [] }]);
    this.focusAfterEdit('milestone-' + id);
  }

  protected removeMilestone(id: string) {
    this.fields()
      .delivery.milestones()
      .value.update((rows) => rows.filter((row) => row.id !== id));
    this.focusAfterEdit('add-milestone');
  }

  protected addTask(row: FieldTree<Milestone>) {
    const id = crypto.randomUUID();
    row.tasks().value.update((tasks) => [...tasks, { id, label: '', done: false }]);
    this.focusAfterEdit('task-' + row.id().value() + '-' + id);
  }

  protected removeTask(row: FieldTree<Milestone>, id: string) {
    row.tasks().value.update((tasks) => tasks.filter((task) => task.id !== id));
    this.focusAfterEdit('add-task-' + row.id().value());
  }
}
