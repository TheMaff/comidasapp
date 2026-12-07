import { Component, DestroyRef, ElementRef, ViewChild, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs/operators';
import { AuthService } from 'src/app/services/auth.service';

const SIDEBAR_PREFERENCE = 'comidasapp.desktop-sidebar.compact';

function readSidebarPreference(): boolean {
  try {
    return globalThis.localStorage.getItem(SIDEBAR_PREFERENCE) === 'true';
  } catch {
    return false;
  }
}

@Component({
  selector: 'app-shell',
  templateUrl: './app-shell.component.html',
  styleUrls: ['./app-shell.component.scss']
})
export class AppShellComponent {
  @ViewChild('mainContent') mainContent?: ElementRef<HTMLElement>;
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  readonly sidebarCompact = signal(readSidebarPreference());

  readonly userName$ = this.auth.user$.pipe(
    map(user => user?.displayName || user?.email?.split('@')[0] || 'Chef')
  );
  readonly userPhoto$ = this.auth.user$.pipe(map(user => user?.photoURL ?? null));
  readonly menu = [
    { icon: 'home', label: 'Inicio', link: '/dashboard', mobile: true },
    { icon: 'event', label: 'Calendario', link: '/planner', mobile: true },
    { icon: 'recipes', label: 'Recetas', link: '/dishes', mobile: true },
    { icon: 'cart', label: 'Compras', link: '/shopping-list', mobile: true },
    { icon: 'profile', label: 'Perfil familiar', link: '/profile', mobile: false }
  ];

  constructor() {
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(() => this.mainContent?.nativeElement.scrollTo({ top: 0 }));
  }

  toggleSidebar() {
    const compact = !this.sidebarCompact();
    this.sidebarCompact.set(compact);
    try {
      globalThis.localStorage.setItem(SIDEBAR_PREFERENCE, String(compact));
    } catch {
      // The toggle still works for this session when storage is unavailable.
    }
  }

  async logout() {
    try {
      await this.auth.logout();
      this.router.navigate(['/login']);
    } catch (error) {
      console.error('Error cerrando sesión', error);
    }
  }
}
