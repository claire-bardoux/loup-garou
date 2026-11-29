import { Component } from '@angular/core';
import { BackButton } from '../../shared/back-button';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [BackButton],
  templateUrl: './header.html',
  styleUrl: './header.css',
})
export class Header {

}
