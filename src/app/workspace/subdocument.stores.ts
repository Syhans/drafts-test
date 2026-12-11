import { signal } from '@angular/core';
import {
  apply,
  applyEach,
  form,
  maxLength,
  pattern,
  required,
  schema,
  Schema,
} from '@angular/forms/signals';
import { signalStore, withLinkedState, withProps } from '@ngrx/signals';
import { DocumentContent, limits } from './document';

function subdocumentStore<T>(initial: () => T, rules: Schema<T>) {
  return signalStore(
    withProps(() => {
      const model = signal(initial());
      return { model, fields: form(model, rules) };
    }),
    withLinkedState(({ model }) => ({ content: model })),
  );
}

function text(limit: number) {
  return schema<string>((path) => {
    required(path, { message: 'This field is required.' });
    pattern(path, /\S/, { message: 'Enter at least one visible character.' });
    maxLength(path, limit, { message: `Use ${limit} characters or fewer.` });
  });
}

export const MetadataStore = subdocumentStore<DocumentContent['metadata']>(
  () => ({ title: '', team: { owner: '' } }),
  schema((path) => {
    apply(path.title, text(limits.title));
    apply(path.team.owner, text(limits.owner));
  }),
);

export const BriefStore = subdocumentStore<DocumentContent['brief']>(
  () => ({ summary: '', body: '', audience: { primary: '' } }),
  schema((path) => {
    apply(path.summary, text(limits.summary));
    apply(path.body, text(limits.body));
    maxLength(path.audience.primary, limits.audience, { message: 'Use 120 characters or fewer.' });
  }),
);

export const DeliveryStore = subdocumentStore<DocumentContent['delivery']>(
  () => ({ milestones: [] }),
  schema((path) => {
    maxLength(path.milestones, limits.milestones);
    applyEach(path.milestones, (milestone) => {
      apply(milestone.label, text(limits.label));
      maxLength(milestone.tasks, limits.tasks);
      applyEach(milestone.tasks, (task) => apply(task.label, text(limits.label)));
    });
  }),
);
