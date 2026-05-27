import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  AlertController,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonModal,
  IonMenuButton,
  IonTextarea,
  IonText,
  IonTitle,
  IonToolbar
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  briefcaseOutline,
  calendarOutline,
  cashOutline,
  checkmarkCircleOutline,
  closeOutline,
  closeCircleOutline,
  createOutline,
  documentTextOutline,
  eyeOutline,
  downloadOutline,
  lockClosedOutline,
  lockOpenOutline,
  peopleOutline,
  timeOutline,
  personOutline,
  pricetagOutline,
  schoolOutline,
  trendingUpOutline,
  trashOutline
} from 'ionicons/icons';
import { firstValueFrom } from 'rxjs';
import { AccessMode, Area, FundingCategory, ProjectDto, ProjectFileEntity } from '../api/models';
import { AccessRequestsApiService } from '../api/access-requests-api.service';
import { AreasApiService } from '../api/areas-api.service';
import { FundingProgramsApiService } from '../api/funding-programs-api.service';
import { InstitutionsApiService } from '../api/institutions-api.service';
import { ProjectFilesApiService } from '../api/project-files-api.service';
import { ProjectsApiService } from '../api/projects-api.service';
import { UsersApiService } from '../api/users-api.service';
import { AdminPinDialogComponent } from '../shared/admin-pin-dialog/admin-pin-dialog.component';

type UserRole = 'admin' | 'user';

interface User {
  id: number;
  name: string;
  role: UserRole;
}

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.page.html',
  styleUrls: ['./dashboard.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonButton,
    IonMenuButton,
    IonTitle,
    IonContent,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardSubtitle,
    IonCardContent,
    IonIcon,
    IonModal,
    IonItem,
    IonLabel,
    IonTextarea,
    IonText,
    AdminPinDialogComponent
  ]
})
export class DashboardPage implements OnInit {
  user: User | null = null;
  allProjects: ProjectDto[] = [];
  myProjects: ProjectDto[] = [];

  totalProjects = 0;
  totalUsers = 0;
  grantedProjects = 0;
  myGrantedProjects = 0;
  totalBudget = 0;
  myBudget = 0;
  pendingRequestsCount = 0;
  recentProjects: ProjectDto[] = [];
  areasCatalog: Area[] = [];
  institutionNameById = new Map<number, string>();
  approvedAccessProjectIds = new Set<number>();
  pendingAccessProjectIds = new Set<number>();
  rejectedAccessProjectIds = new Set<number>();
  selectedProject: ProjectDto | null = null;
  requestingProject: ProjectDto | null = null;
  showDetailsModal = false;
  showAccessModal = false;
  showDeleteModal = false;
  accessReason = '';
  accessRequestMessage = '';
  accessRequestError = '';
  sendingAccessRequest = false;
  loading = false;
  projectFiles: ProjectFileEntity[] = [];
  loadingProjectFiles = false;
  projectFilesError = '';
  downloadingFileId: number | null = null;
  downloadFileError = '';
  projectToDelete: ProjectDto | null = null;

  get isAdmin(): boolean {
    return this.user?.role === 'admin';
  }

  constructor(
    private readonly alertController: AlertController,
    private readonly projectsApi: ProjectsApiService,
    private readonly accessRequestsApi: AccessRequestsApiService,
    private readonly areasApi: AreasApiService,
    private readonly fundingProgramsApi: FundingProgramsApiService,
    private readonly institutionsApi: InstitutionsApiService,
    private readonly projectFilesApi: ProjectFilesApiService,
    private readonly usersApi: UsersApiService,
    private readonly router: Router
  ) {
    addIcons({
      'document-text-outline': documentTextOutline,
      'eye-outline': eyeOutline,
      'download-outline': downloadOutline,
      'trending-up-outline': trendingUpOutline,
      'create-outline': createOutline,
      'trash-outline': trashOutline,
      'checkmark-circle-outline': checkmarkCircleOutline,
      'close-outline': closeOutline,
      'close-circle-outline': closeCircleOutline,
      'lock-closed-outline': lockClosedOutline,
      'lock-open-outline': lockOpenOutline,
      'pricetag-outline': pricetagOutline,
      'calendar-outline': calendarOutline,
      'school-outline': schoolOutline,
      'briefcase-outline': briefcaseOutline,
      'cash-outline': cashOutline,
      'person-outline': personOutline,
      'people-outline': peopleOutline,
      'time-outline': timeOutline
    });
  }

  async ngOnInit(): Promise<void> {
    this.user = this.getCurrentUser();
    await Promise.all([
      this.loadDashboardData(),
      this.loadAreasCatalog(),
      this.loadInstitutionsCatalog(),
      this.loadAccessStatuses()
    ]);
  }

  isOwnProject(project: ProjectDto): boolean {
    if (!this.user || !project.ownerUserId) {
      return false;
    }
    return Number(project.ownerUserId) === Number(this.user.id);
  }

  async openProjectDetails(project: ProjectDto): Promise<void> {
    this.selectedProject = await this.getFreshProject(project);
    if (this.selectedProject.id) {
      try {
        this.selectedProject.areas = await firstValueFrom(this.projectsApi.getAreas(this.selectedProject.id));
        this.selectedProject.areaIds = this.selectedProject.areas.map((area) => area.id);
      } catch {
        this.selectedProject.areas = [];
        this.selectedProject.areaIds = [];
      }
    }
    if (this.selectedProject.id) {
      try {
        this.selectedProject.institutions = await firstValueFrom(this.projectsApi.getInstitutions(this.selectedProject.id));
      } catch {
        this.selectedProject.institutions = [];
      }
    }
    if (this.selectedProject.id) {
      await this.loadProjectFiles(this.selectedProject.id);
    }
    this.showDetailsModal = true;
  }

  private async getFreshProject(project: ProjectDto): Promise<ProjectDto> {
    if (!project.id) {
      return { ...project };
    }

    try {
      const freshProject = await firstValueFrom(this.projectsApi.getById(project.id));
      return {
        ...project,
        ...freshProject,
        areas: freshProject.areas ?? [],
        areaIds: freshProject.areaIds ?? [],
        institutions: freshProject.institutions ?? []
      };
    } catch {
      return { ...project };
    }
  }

  async onProjectOpenRequested(project: ProjectDto): Promise<void> {
    if (this.shouldBlockPrivateDetails(project)) {
      await this.presentPrivateProjectAlert(project);
      return;
    }
    await this.openProjectDetails(project);
  }

  closeDetailsModal(): void {
    this.showDetailsModal = false;
    this.selectedProject = null;
    this.projectFiles = [];
    this.loadingProjectFiles = false;
    this.projectFilesError = '';
    this.downloadingFileId = null;
    this.downloadFileError = '';
  }

  async downloadProjectFile(file: ProjectFileEntity): Promise<void> {
    if (!this.selectedProject?.id || !this.user) {
      this.downloadFileError = 'No se pudo identificar el proyecto o el usuario para descargar.';
      return;
    }

    this.downloadFileError = '';
    this.downloadingFileId = file.id;
    try {
      const blob = await firstValueFrom(
        this.projectFilesApi.downloadProjectFile(this.selectedProject.id, file.id, Number(this.user.id))
      );
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.originalFilename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error: unknown) {
      this.downloadFileError = this.getProjectFilesErrorMessage(error, 'descargar');
    } finally {
      this.downloadingFileId = null;
    }
  }

  goToEdit(project: ProjectDto): void {
    if (!project.id) {
      return;
    }
    void this.router.navigate(['/app/editar-proyecto', project.id]);
  }

  openDeleteModal(project: ProjectDto): void {
    if (!this.isAdmin || !project.id) {
      return;
    }

    this.projectToDelete = project;
    this.showDeleteModal = true;
  }

  closeDeleteModal(): void {
    this.showDeleteModal = false;
    this.projectToDelete = null;
  }

  async confirmDeleteProject(): Promise<void> {
    if (!this.projectToDelete?.id) {
      return;
    }

    try {
      await firstValueFrom(this.projectsApi.delete(this.projectToDelete.id));
      await this.loadDashboardData();
      this.closeDetailsModal();
      this.closeDeleteModal();
    } catch {
      // no-op: mantiene comportamiento simple del dashboard
    }
  }

  get deleteDialogDescription(): string {
    if (!this.projectToDelete) {
      return 'Esta accion no se puede deshacer.';
    }

    return `Vas a eliminar el proyecto "${this.projectToDelete.title}". Esta accion no se puede deshacer.`;
  }

  private async loadDashboardData(): Promise<void> {
    this.loading = true;
    this.user = this.getCurrentUser();
    try {
      this.allProjects = await firstValueFrom(this.projectsApi.getAll());
    } catch {
      this.allProjects = [];
    }

    this.myProjects = this.user?.role !== 'admin'
      ? this.allProjects.filter((p) => p.ownerUserId === this.user?.id)
      : [];

    this.totalProjects = this.allProjects.length;
    this.grantedProjects = this.allProjects.filter((p) => p.isGranted).length;
    this.myGrantedProjects = this.myProjects.filter((p) => p.isGranted).length;
    this.totalBudget = this.allProjects.reduce((sum, p) => sum + (p.budgetOwner ?? 0), 0);
    this.myBudget = this.myProjects.reduce((sum, p) => sum + (p.budgetOwner ?? 0), 0);

    if (this.isAdmin) {
      try {
        const users = await firstValueFrom(this.usersApi.getUsers());
        this.totalUsers = users.length;
      } catch {
        this.totalUsers = 0;
      }
    } else {
      this.totalUsers = 0;
    }

    this.recentProjects = [...this.allProjects]
      .sort((a, b) => this.getTime(b.updatedAt ?? b.createdAt) - this.getTime(a.updatedAt ?? a.createdAt))
      .slice(0, 5);

    let fundingById = new Map<number, ProjectDto['fundingProgram']>();
    try {
      const programs = await firstValueFrom(this.fundingProgramsApi.getAll());
      fundingById = new Map(programs.map((program) => [program.id, program]));
    } catch {
      fundingById = new Map();
    }

    await Promise.all(this.recentProjects.map(async (project) => {
      if (!project.id) {
        return;
      }
      if (project.fundingProgramId && !project.fundingProgram) {
        project.fundingProgram = fundingById.get(project.fundingProgramId) ?? null;
      }
      if (!project.institutions?.length) {
        try {
          project.institutions = await firstValueFrom(this.projectsApi.getInstitutions(project.id));
        } catch {
          project.institutions = [];
        }
      }
      if (!project.areas?.length && !project.areaIds?.length) {
        try {
          project.areas = await firstValueFrom(this.projectsApi.getAreas(project.id));
        } catch {
          project.areas = [];
        }
      }
    }));
    this.loading = false;
  }

  accessLabel(mode: AccessMode): string {
    return mode === AccessMode.PUBLIC ? 'Público' : 'Bajo petición';
  }

  hasApprovedAccess(project: ProjectDto): boolean {
    if (!this.user || this.user.role === 'admin' || this.isOwnProject(project)) {
      return false;
    }
    if (project.accessMode !== AccessMode.REQUEST || !project.id) {
      return false;
    }
    return this.approvedAccessProjectIds.has(Number(project.id));
  }

  hasPendingAccessRequest(project: ProjectDto): boolean {
    if (!this.user || this.user.role === 'admin' || this.isOwnProject(project)) {
      return false;
    }
    if (project.accessMode !== AccessMode.REQUEST || !project.id) {
      return false;
    }
    return this.pendingAccessProjectIds.has(Number(project.id));
  }

  hasRejectedAccessRequest(project: ProjectDto): boolean {
    if (!this.user || this.user.role === 'admin' || this.isOwnProject(project)) {
      return false;
    }
    if (project.accessMode !== AccessMode.REQUEST || !project.id) {
      return false;
    }
    return this.rejectedAccessProjectIds.has(Number(project.id));
  }

  canRequestAccess(project: ProjectDto): boolean {
    if (!this.user || this.user.role === 'admin' || this.isOwnProject(project)) {
      return false;
    }
    if (project.accessMode !== AccessMode.REQUEST || !project.id) {
      return false;
    }
    return !this.hasApprovedAccess(project) && !this.hasPendingAccessRequest(project);
  }

  private shouldBlockPrivateDetails(project: ProjectDto): boolean {
    return (
      project.accessMode === AccessMode.REQUEST &&
      !this.isOwnProject(project) &&
      this.user?.role !== 'admin' &&
      !this.hasApprovedAccess(project)
    );
  }

  private async presentPrivateProjectAlert(project: ProjectDto): Promise<void> {
    const message = this.hasPendingAccessRequest(project)
      ? 'Este proyecto es privado y ya tienes una solicitud pendiente de aprobación.'
      : 'Este proyecto es privado. Solicita acceso al autor para ver los detalles.';

    const buttons: Array<{ text: string; role?: 'cancel'; handler?: () => void }> = [
      { text: 'Cerrar', role: 'cancel' }
    ];

    if (this.canRequestAccess(project)) {
      buttons.push({
        text: 'Solicitar acceso',
        handler: () => this.handleRequestAccess(project)
      });
    }

    const alert = await this.alertController.create({
      header: 'Proyecto privado',
      message,
      buttons
    });

    await alert.present();
  }

  handleRequestAccess(project: ProjectDto): void {
    if (!this.canRequestAccess(project)) {
      return;
    }
    this.requestingProject = project;
    this.accessReason = '';
    this.accessRequestMessage = '';
    this.accessRequestError = '';
    this.sendingAccessRequest = false;
    this.showAccessModal = true;
  }

  closeAccessModal(): void {
    this.showAccessModal = false;
    this.requestingProject = null;
    this.accessReason = '';
    this.accessRequestMessage = '';
    this.accessRequestError = '';
    this.sendingAccessRequest = false;
  }

  async submitAccessRequest(): Promise<void> {
    if (!this.requestingProject?.id || !this.user || !this.accessReason.trim()) {
      return;
    }

    const requestedProjectId = Number(this.requestingProject.id);
    this.sendingAccessRequest = true;
    this.accessRequestError = '';
    this.accessRequestMessage = '';

    try {
      await firstValueFrom(this.accessRequestsApi.createRequest({
        projectId: this.requestingProject.id,
        requesterUserId: this.user.id,
        reason: this.accessReason.trim()
      }));
      if (Number.isFinite(requestedProjectId)) {
        this.pendingAccessProjectIds.add(requestedProjectId);
        this.rejectedAccessProjectIds.delete(requestedProjectId);
        this.approvedAccessProjectIds.delete(requestedProjectId);
      }
      this.closeAccessModal();
    } catch (error: unknown) {
      this.accessRequestError = this.mapHttpErrorToMessage(error);
    } finally {
      this.sendingAccessRequest = false;
    }
  }

  programText(project: ProjectDto): string {
    if (!project.fundingProgram) {
      return 'Sin programa';
    }
    return `${this.programScopeLabel(project.fundingProgram.category)} - ${project.fundingProgram.name}`;
  }

  isEuProject(project: ProjectDto): boolean {
    return project.fundingProgram?.category === FundingCategory.EU;
  }

  hasEuDetails(project: ProjectDto): boolean {
    if (this.isEuProject(project)) {
      return true;
    }
    return !!(
      project.euCallName?.trim() ||
      project.euCallCode?.trim() ||
      project.euTopicTitle?.trim() ||
      project.euTopicCode?.trim()
    );
  }

  institutionsText(project: ProjectDto): string {
    const institutions = project.institutions ?? [];
    if (!institutions.length) {
      return 'Sin instituciones asociadas';
    }

    const hasCoordinator = institutions.some((item) => !!item.isCoordinator);

    return institutions
      .map((item, index) => {
        const fallbackName = this.institutionNameById.get(Number(item.institutionId)) ?? '';
        const institutionName = String(item.institutionName ?? '').trim() || fallbackName || 'Institución no disponible';
        const isCoordinator = institutions.length > 1
          ? (hasCoordinator ? !!item.isCoordinator : index === 0)
          : false;
        return isCoordinator ? `${institutionName} (Coordinadora)` : institutionName;
      })
      .join(', ');
  }

  authorsText(project: ProjectDto): string {
    if (project.authors?.length) {
      return project.authors.map((author) => author.trim()).filter((author) => !!author).join(', ');
    }
    if (project.authorsText?.trim()) {
      return project.authorsText.trim();
    }
    return 'Sin autores';
  }

  areasText(project: ProjectDto): string {
    const names = this.areaNames(project);
    if (names.length) {
      return names.join(', ');
    }
    return project.areaIds?.length ? 'Áreas no disponibles' : 'Sin áreas';
  }

  areaNamesOrFallback(project: ProjectDto): string[] {
    const names = this.areaNames(project);
    return names.length ? names : ['Sin áreas'];
  }

  areaGroupNames(project: ProjectDto): string[] {
    const directGroups = (project.areas ?? [])
      .map((area) => area.groupName?.trim())
      .filter((group): group is string => !!group);

    if (directGroups.length) {
      return Array.from(new Set(directGroups));
    }

    const fallbackGroups = (project.areaIds ?? [])
      .map((id) => Number(id))
      .filter((id) => Number.isFinite(id))
      .map((id) => this.areasCatalog.find((area) => Number(area.id) === id)?.groupName?.trim())
      .filter((group): group is string => !!group);

    if (fallbackGroups.length) {
      return Array.from(new Set(fallbackGroups));
    }

    return ['Sin área'];
  }

  projectPublishedAtLabel(project: ProjectDto | null): string {
    if (!project) {
      return 'Fecha no disponible';
    }
    const publicationDate = project.updatedAt ?? project.createdAt;
    if (!publicationDate) {
      return 'Fecha no disponible';
    }

    const parsedDate = new Date(publicationDate);
    if (!Number.isFinite(parsedDate.getTime())) {
      return 'Fecha no disponible';
    }

    const longDate = new Intl.DateTimeFormat('es-ES', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(parsedDate);

    return longDate.replace(/ de ([a-záéíóúñ])/u, (_, letter: string) => ` de ${letter.toUpperCase()}`);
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

  private areaNames(project: ProjectDto): string[] {
    const directNames = (project.areas ?? [])
      .map((area) => area.name?.trim())
      .filter((name): name is string => !!name);
    if (directNames.length) {
      return Array.from(new Set(directNames));
    }

    const mappedNames = (project.areaIds ?? [])
      .map((id) => Number(id))
      .filter((id) => Number.isFinite(id))
      .map((id) => this.areasCatalog.find((area) => Number(area.id) === id)?.name?.trim())
      .filter((name): name is string => !!name);
    return Array.from(new Set(mappedNames));
  }

  private getTime(value?: string): number {
    if (!value) {
      return 0;
    }

    const t = new Date(value).getTime();
    return Number.isFinite(t) ? t : 0;
  }

  private async loadAreasCatalog(): Promise<void> {
    try {
      this.areasCatalog = await firstValueFrom(this.areasApi.getAreas());
    } catch {
      this.areasCatalog = [];
    }
  }

  private async loadInstitutionsCatalog(): Promise<void> {
    try {
      const institutions = await firstValueFrom(this.institutionsApi.getAll());
      this.institutionNameById = new Map(
        institutions.map((institution) => [Number(institution.id), institution.name])
      );
    } catch {
      this.institutionNameById = new Map<number, string>();
    }
  }

  private async loadProjectFiles(projectId: number): Promise<void> {
    this.loadingProjectFiles = true;
    this.projectFilesError = '';
    this.downloadFileError = '';
    try {
      this.projectFiles = await firstValueFrom(this.projectFilesApi.getProjectFiles(projectId));
    } catch (error: unknown) {
      this.projectFiles = [];
      this.projectFilesError = this.getProjectFilesErrorMessage(error, 'listar');
    } finally {
      this.loadingProjectFiles = false;
    }
  }

  private async loadAccessStatuses(): Promise<void> {
    if (!this.user || this.user.role === 'admin') {
      this.approvedAccessProjectIds = new Set<number>();
      this.pendingAccessProjectIds = new Set<number>();
      this.rejectedAccessProjectIds = new Set<number>();
      return;
    }

    try {
      const [approved, pending, rejected] = await Promise.all([
        firstValueFrom(this.accessRequestsApi.getSent(this.user.id, 'APPROVED')),
        firstValueFrom(this.accessRequestsApi.getSent(this.user.id, 'PENDING')),
        firstValueFrom(this.accessRequestsApi.getSent(this.user.id, 'REJECTED'))
      ]);
      this.approvedAccessProjectIds = new Set(
        approved
          .map((request) => Number(request.projectId))
          .filter((projectId) => Number.isFinite(projectId))
      );
      this.pendingAccessProjectIds = new Set(
        pending
          .map((request) => Number(request.projectId))
          .filter((projectId) => Number.isFinite(projectId))
      );
      this.rejectedAccessProjectIds = new Set(
        rejected
          .map((request) => Number(request.projectId))
          .filter((projectId) => Number.isFinite(projectId))
      );
      this.pendingAccessProjectIds.forEach((projectId) => {
        this.rejectedAccessProjectIds.delete(projectId);
      });
    } catch {
      this.approvedAccessProjectIds = new Set<number>();
      this.pendingAccessProjectIds = new Set<number>();
      this.rejectedAccessProjectIds = new Set<number>();
    }

    try {
      const receivedPending = await firstValueFrom(this.accessRequestsApi.getReceived('PENDING', this.user.id));
      this.pendingRequestsCount = receivedPending.length;
    } catch {
      this.pendingRequestsCount = 0;
    }
  }

  goToSolicitudes(): void {
    if (this.isAdmin) {
      return;
    }
    void this.router.navigate(['/app/solicitudes']);
  }

  goToMisProyectos(): void {
    if (this.isAdmin) {
      return;
    }
    void this.router.navigate(['/app/mis-proyectos']);
  }

  goToProjectsOverview(): void {
    if (this.isAdmin) {
      void this.router.navigate(['/app/buscar-proyecto']);
      return;
    }
    void this.router.navigate(['/app/mis-proyectos']);
  }

  goToGestionUsuarios(): void {
    if (!this.isAdmin) {
      return;
    }
    void this.router.navigate(['/app/gestio-usuarios']);
  }

  private mapHttpErrorToMessage(error: unknown): string {
    const status = error instanceof HttpErrorResponse ? error.status : -1;
    if (status === 0) {
      return 'No se puede conectar con el servidor';
    }
    if (status === 400) {
      return 'Solicitud invalida';
    }
    if (status === 404) {
      return 'No encontrado';
    }
    if (status === 409) {
      return 'Ya existe una solicitud pendiente para este proyecto';
    }
    if (status >= 500) {
      return 'Error interno del servidor';
    }
    return `Error ${status} al procesar la solicitud`;
  }

  formatFileSize(bytes: number): string {
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(2)} MB`;
  }

  private getProjectFilesErrorMessage(error: unknown, action: 'listar' | 'descargar'): string {
    if (!(error instanceof HttpErrorResponse)) {
      return `No se pudieron ${action} los archivos del proyecto.`;
    }
    if (error.status === 0) {
      return `No hay conexión con el servidor para ${action} archivos.`;
    }
    if (error.status === 403) {
      return `No tienes permisos para ${action} archivos de este proyecto.`;
    }
    if (error.status === 404) {
      return `No se encontraron archivos para este proyecto.`;
    }
    if (error.status >= 500) {
      return `Error interno del servidor al ${action} archivos.`;
    }
    return `No se pudieron ${action} los archivos del proyecto.`;
  }

  private getCurrentUser(): User | null {
    const raw = localStorage.getItem('currentUser');
    if (raw) {
      try {
        const user = JSON.parse(raw) as Partial<User>;
        if (typeof user.id !== 'undefined' && user.name) {
          return {
            id: Number(user.id),
            name: user.name,
            role: this.toAppRole(user.role)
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
        role
      };
    }

    return null;
  }

  private toAppRole(role: unknown): UserRole {
    return String(role ?? '').toUpperCase() === 'ADMIN' ? 'admin' : 'user';
  }

  private programScopeLabel(category: FundingCategory): string {
    if (category === FundingCategory.NATIONAL) {
      return 'Nacional';
    }
    if (category === FundingCategory.EU) {
      return 'Internacional - UE';
    }
    if (category === FundingCategory.INT_OTHER) {
      return 'Internacional - Otros (no UE)';
    }
    if (category === FundingCategory.FOUNDATION) {
      return 'Fundaciones';
    }
    return 'Otros';
  }
}





