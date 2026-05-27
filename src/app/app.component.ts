import { Component, DestroyRef, inject } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs/operators';
import {
  IonApp,
  IonBadge,
  IonContent,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonMenu,
  IonMenuToggle,
  IonNote,
  IonRouterOutlet,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  addOutline,
  barChartOutline,
  bookOutline,
  documentTextOutline,
  exitOutline,
  gridOutline,
  mailOutline,
  peopleOutline,
  personOutline,
  searchOutline,
} from 'ionicons/icons';

type UserRole = 'admin' | 'user';

interface MenuPage {
  title: string;
  url: string;
  icon: string;
  adminOnly?: boolean;
}

interface CurrentUser {
  id: number;
  name: string;
  email?: string;
  role: UserRole;
}

interface ProjectLite {
  id: number | string;
  contributorId?: number;
  ownerUserId?: number;
}

interface AccessRequestLite {
  id: string;
  projectId: number | string;
  status?: 'pending' | 'approved' | 'rejected';
}

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  imports: [
    IonApp,
    IonMenu,
    IonContent,
    IonList,
    IonListHeader,
    IonNote,
    IonMenuToggle,
    IonItem,
    IonIcon,
    IonLabel,
    IonBadge,
    IonRouterOutlet,
    RouterLink,
    RouterLinkActive,
  ],
})
export class AppComponent {
  private readonly destroyRef = inject(DestroyRef);

  currentUrl = '';
  currentUser: CurrentUser | null = null;

  private readonly appPages: MenuPage[] = [
    { title: 'Inicio', url: '/app/dashboard', icon: 'grid' },
    { title: 'Gestion de Usuarios', url: '/app/gestio-usuarios', icon: 'people', adminOnly: true },
    { title: 'Mis Proyectos', url: '/app/mis-proyectos', icon: 'document-text' },
    { title: 'Nuevo Proyecto', url: '/app/anadir-proyectos', icon: 'add' },
    { title: 'Solicitudes', url: '/app/solicitudes', icon: 'mail' },
    { title: 'Buscar Proyectos', url: '/app/buscar-proyecto', icon: 'search' },
    { title: 'Estadisticas', url: '/app/estadisticas', icon: 'bar-chart' },
    { title: 'Mi Perfil', url: '/app/miperfil', icon: 'person' },
  ];

  constructor(private readonly router: Router) {
    addIcons({
      'grid-outline': gridOutline,
      'document-text-outline': documentTextOutline,
      'add-outline': addOutline,
      'mail-outline': mailOutline,
      'search-outline': searchOutline,
      'bar-chart-outline': barChartOutline,
      'person-outline': personOutline,
      'exit-outline': exitOutline,
      'book-outline': bookOutline,
      'people-outline': peopleOutline,
    });

    this.currentUrl = this.router.url || window.location.pathname || '';
    this.refreshUser();
    this.ensureAuthForAppRoute();

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((event) => {
        this.currentUrl = event.urlAfterRedirects || event.url || '/';
        this.refreshUser();
        this.ensureAuthForAppRoute();
      });
  }

  get visiblePages(): MenuPage[] {
    if (!this.currentUser) {
      return [];
    }

    return this.appPages.filter((page) => {
      if (this.isAdmin() && (
        page.url === '/app/mis-proyectos' ||
        page.url === '/app/anadir-proyectos' ||
        page.url === '/app/solicitudes'
      )) {
        return false;
      }

      if (page.adminOnly && !this.isAdmin()) {
        return false;
      }
      return true;
    });
  }

  get pendingRequests(): number {
    if (!this.currentUser || this.isAdmin()) {
      return 0;
    }

    const myProjects = this.getProjects().filter((p) => {
      const owner = typeof p.ownerUserId === 'number' ? p.ownerUserId : p.contributorId;
      return Number(owner) === this.currentUser?.id;
    });
    const myProjectIds = new Set(myProjects.map((p) => Number(p.id)));

    return this.getAccessRequests().filter((r) => {
      const status = r.status ?? 'pending';
      return status === 'pending' && myProjectIds.has(Number(r.projectId));
    }).length;
  }

  isAppRoute(): boolean {
    return this.currentUrl.startsWith('/app');
  }

  isContributor(): boolean {
    return !!this.currentUser && !this.isAdmin();
  }

  isRequestsPage(url: string): boolean {
    return url === '/app/solicitudes';
  }

  logout(): void {
    localStorage.removeItem('currentUser');
    localStorage.removeItem('selectedRole');
    this.currentUser = null;
    this.router.navigate(['/']);
  }

  private ensureAuthForAppRoute(): void {
    if (this.isAppRoute() && !this.currentUser) {
      this.router.navigate(['/']);
    }
  }

  private refreshUser(): void {
    this.currentUser = this.readCurrentUser();
  }

  private readCurrentUser(): CurrentUser | null {
    const raw = localStorage.getItem('currentUser');
    if (raw) {
      try {
        const user = JSON.parse(raw) as Partial<CurrentUser>;
        if (typeof user.id !== 'undefined' && user.name) {
          const role = this.toAppRole(user.role);
          return {
            id: Number(user.id),
            name: user.name,
            email: user.email,
            role,
          };
        }
      } catch {
        // fallback below
      }
    }

    const selectedRole = localStorage.getItem('selectedRole');
    if (selectedRole) {
      const role = this.toAppRole(selectedRole);
      return {
        id: role === 'admin' ? 0 : 1,
        name: role === 'admin' ? 'Administrador' : 'Usuario',
        role,
      };
    }

    return null;
  }

  private getProjects(): ProjectLite[] {
    const raw = localStorage.getItem('myProjects');
    if (!raw) {
      return [];
    }

    try {
      return JSON.parse(raw) as ProjectLite[];
    } catch {
      return [];
    }
  }

  private getAccessRequests(): AccessRequestLite[] {
    const raw = localStorage.getItem('accessRequests');
    if (!raw) {
      return [];
    }

    try {
      return JSON.parse(raw) as AccessRequestLite[];
    } catch {
      return [];
    }
  }

  private isAdmin(): boolean {
    return (this.currentUser?.role ?? '').toUpperCase() === 'ADMIN';
  }

  private toAppRole(role: unknown): UserRole {
    return String(role ?? '').toUpperCase() === 'ADMIN' ? 'admin' : 'user';
  }
}

