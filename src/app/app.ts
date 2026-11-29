import { Component, inject } from '@angular/core';
import { ScreenHistory } from './shared/screen-history';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  constructor() {
    inject(ScreenHistory);
  }
}
