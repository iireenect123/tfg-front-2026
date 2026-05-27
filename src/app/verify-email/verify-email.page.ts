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

@Component({
  selector: 'app-verify-email',
  templateUrl: './verify-email.page.html',
  styleUrls: ['./verify-email.page.scss'],
  standalone: true,
  imports: [CommonModule, IonContent, IonCard, IonCardContent, IonText, IonButton],
})
export class VerifyEmailPage implements OnInit {
  loading = true;
  success = false;
  message = 'Verificando email...';

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly authApi: AuthApiService
  ) {}

  async ngOnInit(): Promise<void> {
    const token = (this.route.snapshot.queryParamMap.get('token') ?? '').trim();
    if (!token) {
      this.loading = false;
      this.success = false;
      this.message = 'Token inválido.';
      return;
    }

    try {
      await firstValueFrom(this.authApi.verifyEmail(token));
      this.success = true;
      this.message = 'Email verificado. Ya puedes iniciar sesión.';
    } catch (error: unknown) {
      const status = error instanceof HttpErrorResponse ? error.status : -1;
      if (status === 400) {
        this.message = 'Token inválido.';
      } else if (status === 0) {
        this.message = 'No se puede conectar con el servidor.';
      } else {
        this.message = 'No se pudo verificar el email.';
      }
      this.success = false;
    } finally {
      this.loading = false;
    }
  }

  goToLogin(): void {
    void this.router.navigate(['/login']);
  }
}
