import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  IonButton,
  IonCard,
  IonCardContent,
  IonContent,
  IonIcon,
  IonInput,
  IonItem,
  IonModal,
  IonText,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { bookOutline, closeOutline, eyeOffOutline, eyeOutline, lockClosedOutline, mailOutline, personAddOutline } from 'ionicons/icons';
import { AuthApiService } from '../api/auth-api.service';
import { UserDto } from '../api/models';
import { ScreenHeight, ScreenSize, ScreenSizeService } from '../shared/services/screen-size.service';

@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    IonButton,
    IonIcon,
    IonContent,
    IonCard,
    IonCardContent,
    IonModal,
    IonItem,
    IonInput,
    IonText,
  ],
})
export class LoginPage implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly strictEmailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  email = '';
  password = '';
  showPassword = false;
  errorMessage = '';
  registrationMessage = '';
  forgotPasswordModalOpen = false;
  forgotPasswordEmail = '';
  forgotPasswordError = '';
  forgotPasswordSuccess = '';
  forgotPasswordLoading = false;
  showVerificationCta = false;
  verificationEmailLoading = false;
  verificationInfoMessage = '';
  verificationTargetEmail = '';
  screenSize: ScreenSize = 'desktop';
  screenHeight: ScreenHeight = 'regular';

  constructor(
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    private readonly authApi: AuthApiService,
    private readonly screenSizeService: ScreenSizeService
  ) {
    addIcons({
      
      'close-outline': closeOutline,
      'eye-outline': eyeOutline,
      'eye-off-outline': eyeOffOutline,
      'mail-outline': mailOutline,
      'lock-closed-outline': lockClosedOutline,
      'book-outline': bookOutline,
      'person-add-outline': personAddOutline,
    });
    const currentLayout = this.screenSizeService.currentLayout();
    this.screenSize = currentLayout.size;
    this.screenHeight = currentLayout.height;
    this.screenSizeService.screenLayout$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((layout) => {
        this.screenSize = layout.size;
        this.screenHeight = layout.height;
      });
  }

  get isMobile(): boolean {
    return this.screenSize === 'mobile';
  }

  get isTablet(): boolean {
    return this.screenSize === 'tablet';
  }

  get isDesktop(): boolean {
    return this.screenSize === 'desktop';
  }

  get isWide(): boolean {
    return this.screenSize === 'wide';
  }

  get isShort(): boolean {
    return this.screenHeight === 'short';
  }

  get isTall(): boolean {
    return this.screenHeight === 'tall';
  }

  togglePasswordVisibility(): void {
    this.showPassword = !this.showPassword;
  }

  ngOnInit(): void {
    this.route.queryParamMap.subscribe((params) => {
      const email = params.get('email');
      const registered = params.get('registered');

      if (email) {
        this.email = email;
      }

      this.registrationMessage = registered === '1' ? 'Registro completado correctamente. Ya puedes iniciar sesion.' : '';
    });
  }

  

  goToRegister(): void {
    this.router.navigate(['/registro']);
  }

  openForgotPasswordModal(): void {
    this.forgotPasswordModalOpen = true;
    this.forgotPasswordError = '';
    this.forgotPasswordSuccess = '';
    this.forgotPasswordLoading = false;
    this.forgotPasswordEmail = this.email.trim().toLowerCase();
  }

  get forgotPasswordEmailFormatInvalid(): boolean {
    const email = this.forgotPasswordEmail.trim().toLowerCase();
    return email.length > 0 && !this.strictEmailPattern.test(email);
  }

  closeForgotPasswordModal(): void {
    this.forgotPasswordModalOpen = false;
    this.forgotPasswordError = '';
    this.forgotPasswordSuccess = '';
    this.forgotPasswordLoading = false;
  }

  async submitForgotPassword(event: Event): Promise<void> {
    event.preventDefault();
    this.forgotPasswordError = '';
    this.forgotPasswordSuccess = '';

    const email = this.forgotPasswordEmail.trim().toLowerCase();
    if (!email) {
      this.forgotPasswordError = 'Introduce tu correo electrónico.';
      return;
    }
    if (!this.strictEmailPattern.test(email)) {
      return;
    }

    this.forgotPasswordLoading = true;
    try {
      await firstValueFrom(this.authApi.forgotPassword(email));
      this.forgotPasswordSuccess = 'Si la cuenta existe, te hemos enviado un email con instrucciones.';
    } catch (error: unknown) {
      const status = error instanceof HttpErrorResponse ? error.status : -1;
      if (status === 0) {
        this.forgotPasswordError = 'No se puede conectar con el servidor.';
      } else {
        this.forgotPasswordError = 'No se pudo procesar la solicitud.';
      }
    } finally {
      this.forgotPasswordLoading = false;
    }
  }

  async handleLogin(event: Event): Promise<void> {
    event.preventDefault();
    this.errorMessage = '';
    this.showVerificationCta = false;
    this.verificationInfoMessage = '';

    if (!this.email.trim() || !this.password.trim()) {
      this.errorMessage = 'Por favor, completa todos los campos';
      return;
    }

    const email = this.email.trim().toLowerCase();
    const password = this.password.trim();

    try {
      const user = await firstValueFrom(this.authApi.login(email, password));
      this.persistLegacySession(user);
      const targetRoute = this.authApi.getIsAdmin() ? '/app/dashboard' : '/app/dashboard';
      await this.router.navigate([targetRoute]);
    } catch (error) {
      const status = error instanceof HttpErrorResponse ? error.status : -1;
      if (status === 403) {
        const backendMessage = this.extractBackendErrorMessage(error);
        const normalized = backendMessage.toLowerCase();
        if (normalized.includes('usuario desactivado')) {
          this.showVerificationCta = false;
          this.errorMessage = backendMessage;
        } else {
          this.showVerificationCta = true;
          this.verificationTargetEmail = email;
          this.errorMessage = backendMessage || 'Necesitas verificar tu cuenta antes de iniciar sesión.';
        }
      } else {
        this.errorMessage = this.mapHttpErrorToMessage(error, true);
      }
    }
  }

  async resendVerificationEmail(): Promise<void> {
    this.verificationInfoMessage = '';
    const email = (this.verificationTargetEmail || this.email).trim().toLowerCase();

    if (!email) {
      this.errorMessage = 'Introduce tu correo electrónico para reenviar la verificación.';
      return;
    }
    if (!this.strictEmailPattern.test(email)) {
      this.errorMessage = 'El email no es válido.';
      return;
    }

    this.verificationEmailLoading = true;
    try {
      await firstValueFrom(this.authApi.resendVerificationEmail(email));
      this.verificationInfoMessage = 'Si la cuenta existe, te hemos enviado un email de verificación.';
    } catch (error: unknown) {
      const status = error instanceof HttpErrorResponse ? error.status : -1;
      if (status === 0) {
        this.errorMessage = 'No se puede conectar con el servidor.';
      } else {
        this.errorMessage = 'No se pudo enviar el email de verificación.';
      }
    } finally {
      this.verificationEmailLoading = false;
    }
  }

  private persistLegacySession(user: UserDto): void {
    const appRole = this.mapBackendRoleToAppRole(user.role);
    const name = user.fullName ?? user.name ?? user.email.split('@')[0] ?? 'usuario';

    localStorage.setItem('currentUser', JSON.stringify({
      id: user.id,
      email: user.email,
      name,
      role: appRole
    }));
    localStorage.setItem('selectedRole', appRole);
  }

  private mapBackendRoleToAppRole(role: string | null | undefined): 'admin' | 'user' {
    const normalized = (role ?? '').toUpperCase();
    if (normalized === 'ADMIN') {
      return 'admin';
    }

    return 'user';
  }

  private mapHttpErrorToMessage(error: unknown, isLogin: boolean): string {
    const status = error instanceof HttpErrorResponse ? error.status : -1;

    if (status === 0) {
      return 'No se puede conectar con el servidor';
    }
    if (status === 400) {
      return 'Solicitud invalida. Revisa los datos enviados';
    }
    if (isLogin && status === 401) {
      return 'Credenciales incorrectas';
    }
    if (status === 403) {
      return 'No tienes permisos para esta operacion';
    }
    if (status === 404) {
      return 'Endpoint no encontrado en el backend';
    }
    if (status >= 500) {
      return 'Error interno del servidor';
    }

    return `Error ${status} al procesar la solicitud`;
  }

  private extractBackendErrorMessage(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) {
      return '';
    }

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

