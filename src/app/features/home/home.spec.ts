import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Home } from './home';
import { provideRouter } from '@angular/router';

describe('Home', () => {
  let component: Home;
  let fixture: ComponentFixture<Home>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Home], providers: [provideRouter([])]
    })
    .compileComponents();

    fixture = TestBed.createComponent(Home);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('propose de créer une partie sans lien vers la bibliothèque', () => {
    const createButton = fixture.nativeElement.querySelector('.create-game-button') as HTMLAnchorElement;

    expect(fixture.nativeElement.querySelector('a[href="/role-library"]')).toBeNull();
    expect(createButton.textContent).toContain('Créer une partie');
    expect(createButton.textContent).not.toContain('→');
  });
});
