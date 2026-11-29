import { Location } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';

@Injectable({ providedIn: 'root' })
export class ScreenHistory {
  private readonly location = inject(Location);
  private readonly router = inject(Router);

  constructor() {
    let previousEntry = false;

    this.router.events.subscribe((event) => {
      if (event instanceof NavigationStart) {
        previousEntry = event.restoredState
          ? event.restoredState['grimoirePreviousScreen'] === true
          : this.router.navigated && (
            !this.router.currentNavigation()?.extras.replaceUrl ||
            this.hasPreviousScreen()
          );
      }

      if (event instanceof NavigationEnd) {
        const url = this.location.path(true);
        const state = this.location.getState() as object | null;
        this.location.replaceState(url, '', { ...state, grimoirePreviousScreen: previousEntry });
      }
    });
  }

  back(fallback: string): void {
    if (this.hasPreviousScreen()) {
      this.location.back();
    } else {
      void this.router.navigateByUrl(fallback, { replaceUrl: true });
    }
  }

  private hasPreviousScreen(): boolean {
    const state = this.location.getState() as { grimoirePreviousScreen?: boolean } | null;
    return state?.grimoirePreviousScreen === true;
  }
}
