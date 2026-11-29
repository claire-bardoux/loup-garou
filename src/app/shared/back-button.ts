import { Directive, inject, input } from '@angular/core';
import { ScreenHistory } from './screen-history';

@Directive({
  selector: 'button[appBack]',
  host: { '(click)': 'goBack()' },
})
export class BackButton {
  readonly appBack = input.required<string>();
  private readonly history = inject(ScreenHistory);

  goBack(): void {
    this.history.back(this.appBack());
  }
}
