import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  IonBadge,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonMenuButton,
  IonTitle,
  IonToolbar,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  chevronForwardOutline,
  personOutline,
  searchOutline,
  trashOutline
} from 'ionicons/icons';
import { UsersApiService } from '../api/users-api.service';
import { UserDto } from '../api/models';
import { AuthApiService } from '../api/auth-api.service';
import { AdminPinDialogComponent } from '../shared/admin-pin-dialog/admin-pin-dialog.component';

@Component({
  selector: 'app-gestio-usuarios',
  templateUrl: './gestio-usuarios.page.html',
  styleUrls: ['./gestio-usuarios.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonMenuButton,
    IonTitle,
    IonContent,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardContent,
    IonItem,
    IonLabel,
    IonInput,
    IonList,
    IonBadge,
    IonButton,
    IonIcon,
    AdminPinDialogComponent,
  ],
})
export class GestioUsuariosPage implements OnInit {
  searchQuery = '';
  users: UserDto[] = [];
  currentUser: UserDto | null = null;
  isLoading = false;
  errorMessage = '';
  isDeleteDialogOpen = false;
  pendingDeleteUser: UserDto | null = null;

  constructor(
    private readonly usersApi: UsersApiService,
    private readonly authApi: AuthApiService,
    private readonly router: Router
  ) {
    addIcons({
      'search-outline': searchOutline,
      'person-outline': personOutline,
      'trash-outline': trashOutline,
      'chevron-forward-outline': chevronForwardOutline,
    });
  }

  ngOnInit(): void {
    this.currentUser = this.authApi.currentUser();
    this.loadUsers();
  }

  get filteredUsers(): UserDto[] {
    const query = this.searchQuery.trim().toLowerCase();
    if (!query) {
      return this.users;
    }

    return this.users.filter((user) => {
      const name = this.displayName(user).toLowerCase();
      const email = (user.email ?? '').toLowerCase();
      return name.includes(query) || email.includes(query);
    });
  }

  loadUsers(): void {
    this.isLoading = true;
    this.errorMessage = '';

    this.usersApi.getUsers().subscribe({
      next: (users) => {
        this.users = users;
        this.isLoading = false;
      },
      error: () => {
        this.errorMessage = 'No se pudieron cargar los usuarios';
        this.isLoading = false;
      },
    });
  }

  canDelete(user: UserDto): boolean {
    if (!this.currentUser) {
      return false;
    }

    return String(user.id) !== String(this.currentUser.id);
  }

  openDeleteDialog(user: UserDto): void {
    this.pendingDeleteUser = user;
    this.isDeleteDialogOpen = true;
  }

  closeDeleteDialog(): void {
    this.isDeleteDialogOpen = false;
    this.pendingDeleteUser = null;
  }

  async confirmDeleteWithPin(): Promise<void> {
    if (!this.pendingDeleteUser) {
      return;
    }

    const userId = this.pendingDeleteUser.id;
    this.errorMessage = '';

    try {
      await firstValueFrom(this.usersApi.deleteUser(userId));
      this.users = this.users.filter((candidate) => String(candidate.id) !== String(userId));
      this.closeDeleteDialog();
    } catch (error: unknown) {
      this.errorMessage = this.getDeleteUserErrorMessage(error);
    }
  }

  openUserProjects(user: UserDto): void {
    void this.router.navigate(['/app/proyectos-usuario'], {
      queryParams: {
        userId: user.id,
        userName: this.displayName(user),
      },
    });
  }

  displayName(user: UserDto): string {
    return user.fullName ?? user.name ?? user.email;
  }

  roleLabel(role: string | null): string {
    const normalized = (role ?? '').toUpperCase();

    if (normalized === 'ADMIN') {
      return 'Administrador';
    }
    if (normalized === 'USER') {
      return 'Usuario';
    }
    if (normalized === 'CONTRIBUTOR') {
      return 'Aportador';
    }
    if (normalized === 'CONSUMER') {
      return 'Consultante';
    }
    return role ?? 'Sin rol';
  }

  roleClass(role: string | null): string {
    const normalized = (role ?? '').toUpperCase();
    if (normalized === 'ADMIN') {
      return 'role-admin';
    }
    if (normalized === 'USER') {
      return 'role-consumer';
    }
    if (normalized === 'CONTRIBUTOR') {
      return 'role-contributor';
    }
    if (normalized === 'CONSUMER') {
      return 'role-consumer';
    }
    return 'role-default';
  }

  get deleteDialogTitle(): string {
    return this.pendingDeleteUser
      ? `Eliminar usuario ${this.displayName(this.pendingDeleteUser)}`
      : 'Eliminar usuario';
  }

  get deleteDialogDescription(): string {
    return 'Esta acción eliminará también todos sus proyectos y no se puede deshacer.';
  }

  private getDeleteUserErrorMessage(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) {
      return 'No se pudo eliminar el usuario.';
    }

    if (error.status === 0) {
      return 'No se puede conectar con el servidor.';
    }
    if (error.status === 403) {
      return this.getBackendErrorMessage(error) || 'No tienes permisos para eliminar este usuario.';
    }
    if (error.status === 404) {
      return 'El usuario no existe o ya fue eliminado.';
    }

    return this.getBackendErrorMessage(error) || 'No se pudo eliminar el usuario.';
  }

  private getBackendErrorMessage(error: HttpErrorResponse): string {
    const payload = error.error as unknown;
    if (typeof payload === 'string') {
      return payload.trim();
    }
    if (payload && typeof payload === 'object') {
      const message = (payload as { message?: unknown }).message;
      if (typeof message === 'string') {
        return message.trim();
      }
    }

    return '';
  }
}


