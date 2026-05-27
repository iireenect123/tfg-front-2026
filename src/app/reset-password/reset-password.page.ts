import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  IonButton,
  IonCard,
  IonCardContent,
  IonContent,
  IonInput,
  IonItem,
  IonText,
} from '@ionic/angular/standalone';
import { AuthApiService } from '../api/auth-api.service';

@Component({
  selector: 'app-reset-password',
  templateUrl: './reset-password.page.html',
  styleUrls: ['./reset-password.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    IonContent,
    IonCard,
    IonCardContent,
    IonItem,
    IonInput,
    IonButton,
    IonText,
  ],
})
export class ResetPasswordPage implements OnInit {
  private readonly passwordPattern = /^(?=.*[A-Z])(?=.*\d).+$/;
  token = '';
  newPassword = '';
  confirmPassword = '';
  loading = false;
  errorMessage = '';
  successMessage = '';

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly authApi: AuthApiService
  ) {}

  ngOnInit(): void {
    this.route.queryParamMap.subscribe((params) => {
      this.token = (params.get('token') ?? '').trim();
      if (!this.token) {
        this.errorMessage = 'Token inválido o ausente.';
      }
    });
  }

  get canSubmit(): boolean {
    const password = this.newPassword.trim();
    const confirm = this.confirmPassword.trim();
    return !!this.token
      && !this.loading
      && password.length >= 8
      && this.passwordPattern.test(password)
      && confirm.length > 0
      && password === confirm;
  }

  get passwordRuleMinLengthPending(): boolean {
    const value = this.newPassword.trim();
    return value.length > 0 && value.length < 8;
  }

  get passwordRulePatternPending(): boolean {
    const value = this.newPassword.trim();
    return value.length > 0 && !this.passwordPattern.test(value);
  }

  get passwordMismatch(): boolean {
    const password = this.newPassword.trim();
    const confirm = this.confirmPassword.trim();
    return confirm.length > 0 && password !== confirm;
  }

  async submit(event: Event): Promise<void> {
    event.preventDefault();
    this.errorMessage = '';
    this.successMessage = '';

    const password = this.newPassword.trim();
    const confirm = this.confirmPassword.trim();

    if (!this.token) {
      this.errorMessage = 'Token inválido o ausente.';
      return;
    }
    if (!password || !confirm) {
      this.errorMessage = 'Debes completar ambos campos de contraseña.';
      return;
    }
    if (password.length < 8) {
      this.errorMessage = 'La contraseña debe tener al menos 8 caracteres.';
      return;
    }
    if (!this.passwordPattern.test(password)) {
      this.errorMessage = 'La contraseña debe incluir al menos 1 mayúscula y 1 número.';
      return;
    }
    if (password !== confirm) {
      this.errorMessage = 'Las contraseñas no coinciden.';
      return;
    }

    this.loading = true;
    try {
      await firstValueFrom(this.authApi.resetPassword(this.token, password));
      this.successMessage = 'Contraseña actualizada.';
      setTimeout(() => {
        void this.router.navigate(['/login']);
      }, 1000);
    } catch (error: unknown) {
      const status = error instanceof HttpErrorResponse ? error.status : -1;
      if (status === 400) {
        this.errorMessage = 'Token inválido o ya usado.';
      } else if (status === 0) {
        this.errorMessage = 'No se puede conectar con el servidor.';
      } else {
        this.errorMessage = 'No se pudo actualizar la contraseña.';
      }
    } finally {
      this.loading = false;
    }
  }
}
