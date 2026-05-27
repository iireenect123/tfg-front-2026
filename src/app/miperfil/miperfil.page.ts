import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonDatetime,
  IonDatetimeButton,
  IonHeader,
  IonIcon,
  IonModal,
  IonMenuButton,
  IonTitle,
  IonToolbar,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  eyeOffOutline,
  eyeOutline,
  briefcaseOutline as briefcaseIcon,
  calendarOutline as calendarIcon,
  cashOutline as cashIcon,
  checkmarkCircleOutline as checkmarkIcon,
  closeCircleOutline as closeCircleIcon,
  closeOutline as closeIcon,
  personOutline as personIcon
} from 'ionicons/icons';
import { firstValueFrom } from 'rxjs';
import { ProjectDto, UpdateUserProfileRequest, UserDto } from '../api/models';
import { AuthApiService } from '../api/auth-api.service';
import { ProjectsApiService } from '../api/projects-api.service';
import { UserTermsApiService } from '../api/user-terms-api.service';
import { UsersApiService } from '../api/users-api.service';
import { AdminPinDialogComponent } from '../shared/admin-pin-dialog/admin-pin-dialog.component';

interface ProfileUser {
  id: number;
  name: string;
  email: string;
  role: 'admin' | 'user';
  notifyAccessRequestEmails: boolean;
}

@Component({
  selector: 'app-miperfil',
  templateUrl: './miperfil.page.html',
  styleUrls: ['./miperfil.page.scss'],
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
    IonButton,
    IonIcon,
    IonDatetime,
    IonDatetimeButton,
    IonModal,
    AdminPinDialogComponent,
  ],
})
export class MiperfilPage implements OnInit {
  user: ProfileUser | null = null;
  termsAcceptedText = 'Cargando fecha de aceptacion...';
  profileProjects: ProjectDto[] = [];
  deletedProjectsHistory: ProjectDto[] = [];
  deletedUsersHistory: UserDto[] = [];
  private userNameById = new Map<number, string>();
  deletedHistoryMonthFilter: string | null = null;
  deletedProjectsVisibleCount = 10;
  deletedUsersVisibleCount = 10;
  readonly deletedHistoryFilterMax = `${new Date().getFullYear() + 8}-12-31`;
  loadingProjects = false;
  loadingDeletedHistory = false;
  notifyAccessEmailsEnabled = true;
  savedNotifyAccessEmailsEnabled = true;
  savingNotifySetting = false;
  notificationPreferenceMessage = '';
  notificationPreferenceError = '';
  deleteAccountError = '';
  isDeleteAccountDialogOpen = false;

  isEditingProfile = false;
  savingProfile = false;
  profileSaveError = '';
  profileSaveSuccess = '';
  editFullName = '';
  editEmail = '';
  editPassword = '';
  editConfirmPassword = '';
  showPasswordEditFields = false;
  showNewPassword = false;
  showConfirmPassword = false;
  selectedDeletedProject: ProjectDto | null = null;
  showDeletedProjectDetailsModal = false;
  private readonly strictEmailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  private readonly passwordPattern = /^(?=.*[A-Z])(?=.*\d).+$/;

  constructor(
    private readonly authApi: AuthApiService,
    private readonly projectsApi: ProjectsApiService,
    private readonly userTermsApi: UserTermsApiService,
    private readonly usersApi: UsersApiService,
    private readonly router: Router
  ) {
    addIcons({
      'eye-outline': eyeOutline,
      'eye-off-outline': eyeOffOutline,
      'close-outline': closeIcon,
      'checkmark-circle-outline': checkmarkIcon,
      'close-circle-outline': closeCircleIcon,
      'calendar-outline': calendarIcon,
      'cash-outline': cashIcon,
      'person-outline': personIcon,
      'briefcase-outline': briefcaseIcon
    });
    this.user = this.getCurrentUser();
  }

  async ngOnInit(): Promise<void> {
    this.user = this.getCurrentUser();
    this.syncNotificationToggleWithUser();
    await Promise.all([
      this.loadProfileProjects(),
      this.loadTermsAcceptance(),
      this.loadDeletedHistory()
    ]);
  }

  async ionViewWillEnter(): Promise<void> {
    this.user = this.getCurrentUser();
    this.syncNotificationToggleWithUser();
    await Promise.all([
      this.loadProfileProjects(),
      this.loadTermsAcceptance(),
      this.loadDeletedHistory()
    ]);
  }

  onAccessRequestNotificationToggle(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    const nextValue = target?.checked ?? true;
    this.notifyAccessEmailsEnabled = nextValue;
    this.notificationPreferenceMessage = '';
    this.notificationPreferenceError = '';
  }

  get hasNotifySettingPendingChanges(): boolean {
    return this.notifyAccessEmailsEnabled !== this.savedNotifyAccessEmailsEnabled;
  }

  get deletedHistoryMonthFilterLabel(): string {
    if (!this.deletedHistoryMonthFilter) {
      return 'Todos los meses';
    }
    const parsed = new Date(this.deletedHistoryMonthFilter);
    if (!Number.isFinite(parsed.getTime())) {
      return 'Todos los meses';
    }
    return new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(parsed);
  }

  get filteredDeletedProjectsHistory(): ProjectDto[] {
    const filter = this.extractYearMonth(this.deletedHistoryMonthFilter);
    if (!filter) {
      return this.deletedProjectsHistory;
    }
    return this.deletedProjectsHistory.filter((project) => {
      const ym = this.extractYearMonth(project.deletedAt ?? null);
      return !!ym && ym.year === filter.year && ym.month === filter.month;
    });
  }

  get filteredDeletedUsersHistory(): UserDto[] {
    const filter = this.extractYearMonth(this.deletedHistoryMonthFilter);
    if (!filter) {
      return this.deletedUsersHistory;
    }
    return this.deletedUsersHistory.filter((candidate) => {
      const ym = this.extractYearMonth(candidate.deletedAt ?? null);
      return !!ym && ym.year === filter.year && ym.month === filter.month;
    });
  }

  get visibleDeletedProjectsHistory(): ProjectDto[] {
    return this.filteredDeletedProjectsHistory.slice(0, this.deletedProjectsVisibleCount);
  }

  get visibleDeletedUsersHistory(): UserDto[] {
    return this.filteredDeletedUsersHistory.slice(0, this.deletedUsersVisibleCount);
  }

  get canLoadMoreDeletedProjects(): boolean {
    return this.visibleDeletedProjectsHistory.length < this.filteredDeletedProjectsHistory.length;
  }

  get canLoadMoreDeletedUsers(): boolean {
    return this.visibleDeletedUsersHistory.length < this.filteredDeletedUsersHistory.length;
  }

  async saveNotifySettings(): Promise<void> {
    if (!this.user || this.savingNotifySetting || !this.hasNotifySettingPendingChanges) {
      return;
    }

    const userId = this.toValidUserId(this.user.id);
    if (!userId) {
      this.notifyAccessEmailsEnabled = this.savedNotifyAccessEmailsEnabled;
      this.notificationPreferenceError = 'No se pudo identificar el usuario de la sesion';
      return;
    }

    const previousValue = this.savedNotifyAccessEmailsEnabled;
    this.savingNotifySetting = true;
    this.notificationPreferenceMessage = '';
    this.notificationPreferenceError = '';
    try {
      const updatedUser = await firstValueFrom(
        this.usersApi.updateNotificationSettings(userId, this.notifyAccessEmailsEnabled)
      );
      this.applyUpdatedUser(updatedUser);
      this.notificationPreferenceMessage = 'Preferencia guardada.';
    } catch (error: unknown) {
      this.notifyAccessEmailsEnabled = previousValue;
      this.savedNotifyAccessEmailsEnabled = previousValue;
      this.notificationPreferenceError = this.mapNotificationSettingsError(error);
    } finally {
      this.savingNotifySetting = false;
    }
  }

  openDeleteAccountDialog(): void {
    if (!this.user || this.user.role === 'admin') {
      return;
    }
    this.deleteAccountError = '';
    this.isDeleteAccountDialogOpen = true;
  }

  closeDeleteAccountDialog(): void {
    this.isDeleteAccountDialogOpen = false;
  }

  async confirmDeleteOwnAccount(): Promise<void> {
    if (!this.user || this.user.role === 'admin') {
      return;
    }

    this.deleteAccountError = '';
    const userId = this.user.id;

    try {
      await firstValueFrom(this.usersApi.deleteUser(userId));
      this.closeDeleteAccountDialog();
      this.authApi.logout();
      localStorage.removeItem('currentUser');
      await this.router.navigate(['/login']);
    } catch (error: unknown) {
      this.deleteAccountError = this.getDeleteAccountErrorMessage(error);
    }
  }

  get userInitials(): string {
    const name = this.user?.name?.trim();
    if (!name) {
      return 'U';
    }
    return name
      .split(/\s+/)
      .filter((part) => !!part)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('');
  }

  get canSaveProfileChanges(): boolean {
    if (!this.user || this.savingProfile) {
      return false;
    }

    const currentName = this.user.name.trim();
    const currentEmail = this.user.email.trim().toLowerCase();
    const newName = this.editFullName.trim();
    const newEmail = this.editEmail.trim().toLowerCase();
    const newPassword = this.editPassword.trim();
    const confirmPassword = this.editConfirmPassword.trim();
    if (newPassword || confirmPassword) {
      if (!newPassword || !confirmPassword) {
        return false;
      }
      if (newPassword !== confirmPassword) {
        return false;
      }
      if (newPassword.length < 8) {
        return false;
      }
      if (!this.passwordPattern.test(newPassword)) {
        return false;
      }
    }
    if (newEmail && !this.isEmailValid(newEmail)) {
      return false;
    }

    return newName !== currentName || newEmail !== currentEmail || newPassword.length > 0;
  }

  get showEmailRule(): boolean {
    return this.editEmail.trim().length > 0 && !this.isEmailValid(this.editEmail.trim().toLowerCase());
  }

  get showPasswordRules(): boolean {
    return this.editPassword.trim().length > 0;
  }

  get passwordRuleMinLengthPending(): boolean {
    const value = this.editPassword.trim();
    return value.length > 0 && value.length < 8;
  }

  get passwordRulePatternPending(): boolean {
    const value = this.editPassword.trim();
    return value.length > 0 && !this.passwordPattern.test(value);
  }

  get passwordMismatchLive(): boolean {
    const passwordValue = this.editPassword.trim();
    const confirmPasswordValue = this.editConfirmPassword.trim();
    return confirmPasswordValue.length > 0 && passwordValue !== confirmPasswordValue;
  }

  goToMisProyectos(): void {
    void this.router.navigate(['/app/mis-proyectos']);
  }

  projectTypeLabel(project: ProjectDto): string {
    return project.isConsortium ? 'CONSORCIO' : 'INDIVIDUAL';
  }

  deletedProjectAuthorName(project: ProjectDto): string {
    const ownerId = Number(project.ownerUserId);
    if (!Number.isFinite(ownerId) || ownerId <= 0) {
      return '-';
    }
    return this.userNameById.get(ownerId) ?? `Usuario #${ownerId}`;
  }

  formatDeletedAtLabel(value?: string | null): string {
    if (!value) {
      return '-';
    }
    const parsed = new Date(value);
    if (!Number.isFinite(parsed.getTime())) {
      return '-';
    }
    return new Intl.DateTimeFormat('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(parsed);
  }

  async openDeletedProjectDetails(project: ProjectDto): Promise<void> {
    this.selectedDeletedProject = { ...project };
    if (this.selectedDeletedProject.id && !this.selectedDeletedProject.areas?.length && !this.selectedDeletedProject.areaIds?.length) {
      try {
        this.selectedDeletedProject.areas = await firstValueFrom(this.projectsApi.getAreas(this.selectedDeletedProject.id));
      } catch {
        this.selectedDeletedProject.areas = [];
      }
    }
    if (this.selectedDeletedProject.id && !this.selectedDeletedProject.institutions?.length) {
      try {
        this.selectedDeletedProject.institutions = await firstValueFrom(this.projectsApi.getInstitutions(this.selectedDeletedProject.id));
      } catch {
        this.selectedDeletedProject.institutions = [];
      }
    }
    this.showDeletedProjectDetailsModal = true;
  }

  closeDeletedProjectDetails(): void {
    this.showDeletedProjectDetailsModal = false;
    this.selectedDeletedProject = null;
  }

  onDeletedHistoryMonthFilterChange(): void {
    this.deletedProjectsVisibleCount = 10;
    this.deletedUsersVisibleCount = 10;
  }

  clearDeletedHistoryMonthFilter(): void {
    this.deletedHistoryMonthFilter = null;
    this.onDeletedHistoryMonthFilterChange();
  }

  loadMoreDeletedProjects(): void {
    this.deletedProjectsVisibleCount += 10;
  }

  loadMoreDeletedUsers(): void {
    this.deletedUsersVisibleCount += 10;
  }

  formatProjectStartDate(startDate?: string | null): string {
    if (!startDate) {
      return '-';
    }
    const match = startDate.trim().match(/^(\d{4})-(\d{2})/);
    if (!match) {
      return '-';
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
      return '-';
    }
    const monthLabels = [
      'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
      'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
    ];
    return `${monthLabels[month - 1]} ${year}`;
  }

  deletedProjectAuthorsText(project: ProjectDto): string {
    if (project.authors?.length) {
      return project.authors.map((author) => author.trim()).filter((author) => !!author).join(', ');
    }
    if (project.authorsText?.trim()) {
      return project.authorsText.trim();
    }
    return 'Sin autores';
  }

  deletedProjectProgramText(project: ProjectDto): string {
    if (!project.fundingProgram) {
      return 'Sin programa';
    }
    return `${this.programScopeLabel(project.fundingProgram.category)} - ${project.fundingProgram.name}`;
  }

  deletedProjectInstitutionsText(project: ProjectDto): string {
    const institutions = project.institutions ?? [];
    if (!institutions.length) {
      return 'Sin instituciones asociadas';
    }
    return institutions
      .map((item) => (item.institutionName?.trim() || 'Institucion no disponible'))
      .join(', ');
  }

  deletedProjectAreaNames(project: ProjectDto): string[] {
    const names = (project.areas ?? [])
      .map((area) => area.name?.trim())
      .filter((name): name is string => !!name);
    return names.length ? Array.from(new Set(names)) : ['Sin areas'];
  }

  deletedProjectAreaGroupNames(project: ProjectDto): string[] {
    const directGroups = (project.areas ?? [])
      .map((area) => area.groupName?.trim())
      .filter((group): group is string => !!group);

    if (directGroups.length) {
      return Array.from(new Set(directGroups));
    }

    return ['Sin area'];
  }

  deletedProjectAccessLabel(project: ProjectDto): string {
    return project.accessMode === 'PUBLIC' ? 'Público' : 'Bajo petición';
  }

  deletedProjectHasEuDetails(project: ProjectDto): boolean {
    return !!(
      project.euCallName?.trim() ||
      project.euCallCode?.trim() ||
      project.euTopicTitle?.trim() ||
      project.euTopicCode?.trim()
    );
  }

  toggleNewPasswordVisibility(): void {
    this.showNewPassword = !this.showNewPassword;
  }

  toggleConfirmPasswordVisibility(): void {
    this.showConfirmPassword = !this.showConfirmPassword;
  }

  async enablePasswordEdit(): Promise<void> {
    this.showPasswordEditFields = true;
  }

  startEditingProfile(): void {
    if (!this.user) {
      return;
    }

    this.isEditingProfile = true;
    this.profileSaveError = '';
    this.profileSaveSuccess = '';
    this.editFullName = this.user.name;
    this.editEmail = this.user.email;
    this.editPassword = '';
    this.editConfirmPassword = '';
    this.showPasswordEditFields = false;
    this.showNewPassword = false;
    this.showConfirmPassword = false;
  }

  cancelEditingProfile(): void {
    this.isEditingProfile = false;
    this.profileSaveError = '';
    this.profileSaveSuccess = '';
    this.editPassword = '';
    this.editConfirmPassword = '';
    this.showPasswordEditFields = false;
    this.showNewPassword = false;
    this.showConfirmPassword = false;
  }

  async saveProfileChanges(): Promise<void> {
    if (!this.user) {
      this.profileSaveError = 'No hay usuario activo.';
      return;
    }

    this.profileSaveError = '';
    this.profileSaveSuccess = '';

    const payload = this.buildUpdatePayload();
    const passwordValue = this.editPassword.trim();
    const confirmPasswordValue = this.editConfirmPassword.trim();

    if (!payload) {
      this.profileSaveError = 'No hay cambios para guardar.';
      return;
    }
    if (passwordValue || confirmPasswordValue) {
      if (!passwordValue || !confirmPasswordValue) {
        this.profileSaveError = 'Debes completar contraseña y confirmación.';
        return;
      }
      if (passwordValue !== confirmPasswordValue) {
        this.profileSaveError = 'Las contraseñas no coinciden.';
        return;
      }
      if (passwordValue.length < 8) {
        this.profileSaveError = 'La contraseña debe tener al menos 8 caracteres.';
        return;
      }
      if (!this.passwordPattern.test(passwordValue)) {
        this.profileSaveError = 'La contraseña debe incluir al menos 1 mayúscula y 1 número.';
        return;
      }
    }
    if (payload.email && !this.isEmailValid(payload.email)) {
      this.profileSaveError = 'El email debe tener un formato valido (ejemplo@dominio.com).';
      return;
    }

    this.savingProfile = true;
    try {
      const updatedUser = await firstValueFrom(this.usersApi.updateProfile(this.user.id, payload));
      this.applyUpdatedUser(updatedUser);
      this.profileSaveSuccess = 'Perfil actualizado correctamente.';
      this.isEditingProfile = false;
      this.editPassword = '';
      this.editConfirmPassword = '';
      this.showPasswordEditFields = false;
      this.showNewPassword = false;
      this.showConfirmPassword = false;
    } catch (error: unknown) {
      this.profileSaveError = this.mapProfileUpdateError(error);
    } finally {
      this.savingProfile = false;
    }
  }

  private buildUpdatePayload(): UpdateUserProfileRequest | null {
    if (!this.user) {
      return null;
    }

    const payload: UpdateUserProfileRequest = {};
    const currentName = this.user.name.trim();
    const currentEmail = this.user.email.trim().toLowerCase();
    const newName = this.editFullName.trim();
    const newEmail = this.editEmail.trim().toLowerCase();
    const newPassword = this.editPassword.trim();

    if (newName && newName !== currentName) {
      payload.fullName = newName;
    }

    if (newEmail && newEmail !== currentEmail) {
      payload.email = newEmail;
    }
    if (newPassword) {
      payload.passwordHash = newPassword;
    }

    return Object.keys(payload).length ? payload : null;
  }

  private applyUpdatedUser(updatedUser: UserDto): void {
    const fullName = (updatedUser.fullName ?? updatedUser.name ?? this.user?.name ?? '').trim();
    const normalizedName = fullName || this.user?.name || 'Usuario';
    const normalizedEmail = (updatedUser.email ?? this.user?.email ?? '').trim().toLowerCase();
    const appRole: 'admin' | 'user' = String(updatedUser.role ?? this.user?.role ?? '')
      .toUpperCase() === 'ADMIN' ? 'admin' : 'user';
    const normalizedId = this.toValidUserId(updatedUser.id) ?? this.toValidUserId(this.user?.id) ?? 0;

    const nextUser: ProfileUser = {
      id: normalizedId,
      name: normalizedName,
      email: normalizedEmail,
      role: appRole,
      notifyAccessRequestEmails: updatedUser.notifyAccessRequestEmails ?? this.user?.notifyAccessRequestEmails ?? true,
    };

    this.user = nextUser;
    this.authApi.setCurrentUser({
      id: nextUser.id,
      email: nextUser.email,
      fullName: nextUser.name,
      name: nextUser.name,
      role: appRole.toUpperCase(),
      notifyAccessRequestEmails: nextUser.notifyAccessRequestEmails,
    });

    localStorage.setItem('currentUser', JSON.stringify({
      id: nextUser.id,
      email: nextUser.email,
      fullName: nextUser.name,
      name: nextUser.name,
      role: appRole,
      notifyAccessRequestEmails: nextUser.notifyAccessRequestEmails,
    }));

    this.editFullName = nextUser.name;
    this.editEmail = nextUser.email;
    this.syncNotificationToggleWithUser();
  }

  private syncNotificationToggleWithUser(): void {
    const enabled = this.user?.notifyAccessRequestEmails ?? true;
    this.notifyAccessEmailsEnabled = enabled;
    this.savedNotifyAccessEmailsEnabled = enabled;
  }

  private isEmailValid(value: string): boolean {
    return this.strictEmailPattern.test(value);
  }

  private mapProfileUpdateError(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) {
      return 'No se pudo actualizar el perfil.';
    }

    if (error.status === 400) {
      return 'Datos inválidos. Revisa nombre, correo y contraseña.';
    }
    if (error.status === 404) {
      return 'Usuario no encontrado.';
    }
    if (error.status === 409) {
      return 'Ese correo ya está en uso por otro usuario.';
    }
    if (error.status === 0) {
      return 'No se pudo conectar con el servidor.';
    }

    return 'No se pudo actualizar el perfil.';
  }

  private mapNotificationSettingsError(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) {
      return 'No se pudo guardar la preferencia';
    }

    if (error.status === 0) {
      return 'No se puede conectar con el servidor';
    }
    if (error.status === 400) {
      return 'Solicitud inválida';
    }
    if (error.status === 404) {
      return 'Usuario no encontrado';
    }

    return 'No se pudo guardar la preferencia';
  }

  private getDeleteAccountErrorMessage(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) {
      return 'No se pudo eliminar tu cuenta.';
    }
    if (error.status === 0) {
      return 'No se puede conectar con el servidor.';
    }
    if (error.status === 403) {
      return 'No tienes permisos para eliminar esta cuenta.';
    }
    if (error.status === 404) {
      return 'La cuenta no existe o ya fue eliminada.';
    }
    return 'No se pudo eliminar tu cuenta.';
  }

  private async loadProfileProjects(): Promise<void> {
    if (!this.user) {
      this.profileProjects = [];
      return;
    }

    this.loadingProjects = true;
    try {
      const projects = await firstValueFrom(this.projectsApi.getAll());
      const currentUserId = Number(this.user.id);
      this.profileProjects = projects
        .filter((project) => Number(project.ownerUserId) === currentUserId)
        .sort((a, b) => {
          const tA = new Date(a.updatedAt ?? a.createdAt ?? '').getTime();
          const tB = new Date(b.updatedAt ?? b.createdAt ?? '').getTime();
          return (Number.isFinite(tB) ? tB : 0) - (Number.isFinite(tA) ? tA : 0);
        });
    } catch {
      this.profileProjects = [];
    } finally {
      this.loadingProjects = false;
    }
  }

  private async loadDeletedHistory(): Promise<void> {
    if (!this.user || this.user.role !== 'admin') {
      this.deletedProjectsHistory = [];
      this.deletedUsersHistory = [];
      return;
    }

    this.loadingDeletedHistory = true;
    try {
      const [projects, users] = await Promise.all([
        firstValueFrom(this.projectsApi.getAll(true)),
        firstValueFrom(this.usersApi.getUsers(true))
      ]);

      this.userNameById = new Map(
        (users ?? []).map((candidate) => {
          const id = Number(candidate.id);
          const name = (candidate.fullName ?? candidate.name ?? '').trim() || `Usuario #${id}`;
          return [id, name] as const;
        }).filter(([id]) => Number.isFinite(id) && id > 0)
      );

      this.deletedProjectsHistory = (projects ?? [])
        .filter((project) => !!project.deletedAt)
        .sort((a, b) => this.getTime(b.deletedAt ?? b.updatedAt ?? b.createdAt) - this.getTime(a.deletedAt ?? a.updatedAt ?? a.createdAt));

      this.deletedUsersHistory = (users ?? [])
        .filter((candidate) => !!candidate.deletedAt)
        .sort((a, b) => this.getTime(b.deletedAt ?? '') - this.getTime(a.deletedAt ?? ''));

      this.deletedProjectsVisibleCount = 10;
      this.deletedUsersVisibleCount = 10;
    } catch {
      this.deletedProjectsHistory = [];
      this.deletedUsersHistory = [];
    } finally {
      this.loadingDeletedHistory = false;
    }
  }

  private async loadTermsAcceptance(): Promise<void> {
    if (!this.user?.id) {
      this.termsAcceptedText = 'No aceptado';
      return;
    }

    try {
      const acceptance = await firstValueFrom(this.userTermsApi.getLatestByUserId(Number(this.user.id)));
      if (!acceptance?.acceptedAt) {
        this.termsAcceptedText = 'No aceptado';
        return;
      }
      this.termsAcceptedText = `Aceptado el ${this.formatAcceptedDate(acceptance.acceptedAt)}`;
    } catch (error: unknown) {
      if (error instanceof HttpErrorResponse && error.status === 404) {
        this.termsAcceptedText = 'No aceptado';
        return;
      }
      this.termsAcceptedText = 'Fecha de aceptacion no disponible';
    }
  }

  private formatAcceptedDate(isoDate: string): string {
    const parsed = new Date(isoDate);
    if (!Number.isFinite(parsed.getTime())) {
      return 'fecha no disponible';
    }

    return new Intl.DateTimeFormat('es-ES', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    }).format(parsed);
  }

  private getTime(value?: string): number {
    if (!value) {
      return 0;
    }

    const parsed = new Date(value).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
  }

  private extractYearMonth(rawDate: string | null): { year: number; month: number } | null {
    if (!rawDate) {
      return null;
    }
    const match = rawDate.trim().match(/^(\d{4})-(\d{2})/);
    if (!match) {
      return null;
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
      return null;
    }
    return { year, month };
  }

  private getCurrentUser(): ProfileUser | null {
    const sessionUser = this.authApi.currentUser();
    if (sessionUser?.email) {
      const sessionUserId = this.toValidUserId(sessionUser.id);
      if (!sessionUserId) {
        return null;
      }

      return {
        id: sessionUserId,
        name: sessionUser.fullName ?? sessionUser.name ?? sessionUser.email.split('@')[0] ?? 'Usuario',
        email: sessionUser.email,
        role: String(sessionUser.role ?? '').toUpperCase() === 'ADMIN' ? 'admin' : 'user',
        notifyAccessRequestEmails: sessionUser.notifyAccessRequestEmails ?? true,
      };
    }

    const currentUserRaw = localStorage.getItem('currentUser');
    if (currentUserRaw) {
      try {
        const parsed = JSON.parse(currentUserRaw) as Partial<ProfileUser>;
        const parsedUserId = this.toValidUserId(parsed.id);
        if (parsed.email && parsedUserId) {
          return {
            id: parsedUserId,
            name: parsed.name ?? 'Usuario Demo',
            email: parsed.email,
            role: String(parsed.role ?? '').toUpperCase() === 'ADMIN' ? 'admin' : 'user',
            notifyAccessRequestEmails: parsed.notifyAccessRequestEmails ?? true,
          };
        }
      } catch {
        // fallback
      }
    }

    return null;
  }

  private toValidUserId(value: unknown): number | null {
    const normalized = typeof value === 'string' ? value.trim() : value;
    const parsed = Number(normalized);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return null;
    }
    return parsed;
  }

  private programScopeLabel(category: string): string {
    if (category === 'NATIONAL') {
      return 'Nacional';
    }
    if (category === 'EU') {
      return 'Internacional - UE';
    }
    if (category === 'INT_OTHER') {
      return 'Internacional - Otros (no UE)';
    }
    if (category === 'FOUNDATION') {
      return 'Fundaciones';
    }
    return 'Otros';
  }
}


