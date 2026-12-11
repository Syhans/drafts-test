import { Component, computed, input } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';

@Component({
  selector: 'app-text-field',
  imports: [FormField],
  template: `
    <label [for]="name()">{{ label() }}</label>
    @if (rows()) {
      <textarea
        [id]="name()"
        [rows]="rows()"
        [formField]="field()"
        [attr.aria-invalid]="invalid()"
        [attr.aria-describedby]="invalid() ? name() + '-error' : null"
      ></textarea>
    } @else {
      <input
        [id]="name()"
        [formField]="field()"
        [attr.aria-invalid]="invalid()"
        [attr.aria-describedby]="invalid() ? name() + '-error' : null"
      />
    }
    @if (invalid()) {
      <small class="error" [id]="name() + '-error'">{{ field()().errors()[0]?.message }}</small>
    }
  `,
  styles: ':host { display:block; min-width:0 } .error {color:#81351f}',
})
export class TextField {
  readonly field = input.required<FieldTree<string>>();
  readonly name = input.required<string>();
  readonly label = input.required<string>();
  readonly rows = input(0);
  protected readonly invalid = computed(() => this.field()().invalid());
}
