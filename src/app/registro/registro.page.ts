import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  IonButton,
  IonCard,
  IonCardContent,
  IonCheckbox,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonModal,
  IonTitle,
  IonText,
  IonToolbar,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { eyeOffOutline, eyeOutline, logInOutline } from 'ionicons/icons';
import { AuthApiService } from '../api/auth-api.service';
import { UserTermsApiService } from '../api/user-terms-api.service';
import { ScreenHeight, ScreenSize, ScreenSizeService } from '../shared/services/screen-size.service';

@Component({
  selector: 'app-registro',
  templateUrl: './registro.page.html',
  styleUrls: ['./registro.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    IonContent,
    IonCard,
    IonCardContent,
    IonItem,
    IonInput,
    IonLabel,
    IonCheckbox,
    IonModal,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonText,
    IonButton,
    IonIcon,
  ],
})
export class RegistroPage {
  private readonly destroyRef = inject(DestroyRef);
  private readonly strictEmailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  readonly termsModalText = `Compromiso de uso y confidencialidad
Al registrarme y acceder a esta plataforma, declaro que utilizaré los documentos y la información asociada exclusivamente con fines de consulta y evaluación dentro del marco permitido. Me comprometo a mantener la confidencialidad del contenido, y a no copiar, distribuir, compartir, publicar ni poner a disposición de terceros, total o parcialmente, los documentos o sus datos sin autorización expresa. Asimismo, me comprometo a no reutilizar el contenido para fines indebidos, incluyendo el plagio o la reproducción no autorizada, y a respetar en todo momento la normativa vigente en materia de propiedad intelectual, protección de datos y cualquier otra regulación aplicable.`;

  loadingRegister = false;
  errorMessage = '';
  showPassword = false;
  showConfirmPassword = false;
  termsModalOpen = false;
  screenSize: ScreenSize = 'desktop';
  screenHeight: ScreenHeight = 'regular';

  readonly registerForm = this.formBuilder.group({
    email: ['', [Validators.required, Validators.email, Validators.pattern(this.strictEmailPattern)]],
    name: ['', [Validators.required]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.pattern(/^(?=.*[A-Z])(?=.*\d).+$/)]],
    confirmPassword: ['', [Validators.required]],
    termsAccepted: [false, [Validators.requiredTrue]],
  });

  constructor(
    private readonly formBuilder: FormBuilder,
    private readonly router: Router,
    private readonly authApi: AuthApiService,
    private readonly userTermsApi: UserTermsApiService,
    private readonly screenSizeService: ScreenSizeService
  ) {
    addIcons({
      'log-in-outline': logInOutline,
      'eye-outline': eyeOutline,
      'eye-off-outline': eyeOffOutline,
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

  toggleConfirmPasswordVisibility(): void {
    this.showConfirmPassword = !this.showConfirmPassword;
  }

  async goToLogin(): Promise<void> {
    await this.router.navigateByUrl('/login');
  }

  async onRegister(): Promise<void> {
    if (this.registerForm.invalid || this.passwordMismatch) {
      this.registerForm.markAllAsTouched();
      return;
    }

    const email = (this.registerForm.controls.email.value ?? '').trim().toLowerCase();
    const name = (this.registerForm.controls.name.value ?? '').trim();
    const password = this.registerForm.controls.password.value ?? '';

    this.loadingRegister = true;
    this.errorMessage = '';

    try {
      const registeredUser = await firstValueFrom(this.authApi.register(email, name, password));
      const userId = this.extractRegisteredUserId(registeredUser);
      const acceptedAt = new Date().toISOString();

      if (Number.isFinite(userId) && userId > 0) {
        try {
          await firstValueFrom(this.userTermsApi.acceptTerms(userId, acceptedAt));
        } catch {
        }
      }

      this.loadingRegister = false;
      await this.router.navigate(['/login'], {
        queryParams: {
          email,
          registered: '1'
        },
      });
    } catch (error) {
      this.loadingRegister = false;
      const status = (error as HttpErrorResponse)?.status ?? -1;
      if (status === 0) {
        this.errorMessage = 'No se puede conectar con el servidor';
      } else if (status === 409) {
        this.errorMessage = 'El email ya esta registrado';
      } else if (status === 400) {
        this.errorMessage = 'Solicitud invalida. Revisa los datos enviados';
      } else if (status === 404) {
        this.errorMessage = 'Endpoint no encontrado en el backend';
      } else if (status >= 500) {
        this.errorMessage = 'Error interno del servidor';
      } else {
        this.errorMessage = `Error ${status} al procesar la solicitud`;
      }
    }
  }

  get emailInvalid(): boolean {
    const control = this.registerForm.controls.email;
    return control.invalid && (control.dirty || control.touched);
  }

  get nameInvalid(): boolean {
    const control = this.registerForm.controls.name;
    return control.invalid && (control.dirty || control.touched);
  }

  get passwordInvalid(): boolean {
    const control = this.registerForm.controls.password;
    return control.invalid && (control.dirty || control.touched);
  }

  get confirmPasswordInvalid(): boolean {
    const control = this.registerForm.controls.confirmPassword;
    return control.invalid && (control.dirty || control.touched);
  }

  get termsAcceptedInvalid(): boolean {
    const control = this.registerForm.controls.termsAccepted;
    return control.invalid && (control.dirty || control.touched);
  }

  get passwordMismatch(): boolean {
    const password = this.registerForm.controls.password.value ?? '';
    const confirmPassword = this.registerForm.controls.confirmPassword.value ?? '';
    if (!confirmPassword) {
      return false;
    }

    return password !== confirmPassword;
  }

  openTermsModal(): void {
    this.termsModalOpen = true;
  }

  closeTermsModal(): void {
    this.termsModalOpen = false;
  }

  acceptTermsFromModal(): void {
    this.registerForm.controls.termsAccepted.setValue(true);
    this.registerForm.controls.termsAccepted.markAsTouched();
    this.closeTermsModal();
  }

  private extractRegisteredUserId(registeredUser: unknown): number {
    const response = registeredUser as Record<string, unknown> | null;
    const nestedUser = response?.['user'] as Record<string, unknown> | null;
    const nestedData = response?.['data'] as Record<string, unknown> | null;
    const candidates = [
      response?.['id'],
      response?.['userId'],
      nestedUser?.['id'],
      nestedUser?.['userId'],
      nestedData?.['id'],
      nestedData?.['userId']
    ];

    for (const candidate of candidates) {
      const id = Number(candidate);
      if (Number.isFinite(id) && id > 0) {
        return id;
      }
    }

    return NaN;
  }
}

