import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  IonButton,
  IonCard,
  IonCardContent,
  IonContent,
  IonText,
} from '@ionic/angular/standalone';
import { AuthApiService } from '../api/auth-api.service';
import { setPasswordChangeState } from '../api/password-change-state';

@Component({
  selector: 'app-confirm-password-change',
  templateUrl: './confirm-password-change.page.html',
  styleUrls: ['./confirm-password-change.page.scss'],
  standalone: true,
  imports: [CommonModule, IonContent, IonCard, IonCardContent, IonText, IonButton],
})
export class ConfirmPasswordChangePage implements OnInit {
  loading = true;
  message = 'Validando enlace...';
  errorMessage = '';

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly authApi: AuthApiService
  ) {}

  async ngOnInit(): Promise<void> {
    const token = (this.route.snapshot.queryParamMap.get('token') ?? '').trim();
    if (!token) {
      this.loading = false;
      this.errorMessage = 'Token inválido o ya usado.';
      return;
    }

    try {
      await firstValueFrom(this.authApi.confirmPasswordChange(token));
      setPasswordChangeState(token);
      this.message = 'Confirmación completada. Te llevamos a Mi Perfil.';
      setTimeout(() => {
        void this.router.navigate(['/app/miperfil']);
      }, 800);
    } catch (error: unknown) {
      const status = error instanceof HttpErrorResponse ? error.status : -1;
      if (status === 400) {
        this.errorMessage = 'Token inválido o ya usado.';
      } else if (status === 0) {
        this.errorMessage = 'No se puede conectar con el servidor.';
      } else {
        this.errorMessage = 'No se pudo confirmar el cambio de contraseña.';
      }
    } finally {
      this.loading = false;
    }
  }

  goToProfile(): void {
    void this.router.navigate(['/app/miperfil']);
  }
}
