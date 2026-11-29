import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GameSave } from '../game-play/game-save';

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  readonly canResume = inject(GameSave).canResume;
}
