import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  AlertController,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardTitle,  IonContent,
  IonHeader,
  IonIcon,
  IonModal,
  IonMenuButton,
  IonText,
  IonTitle,
  IonToolbar
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  addOutline,
  briefcaseOutline,
  calendarOutline,
  cashOutline,
  checkmarkCircleOutline,
  closeCircleOutline,
  closeOutline,
  createOutline,
  documentTextOutline,
  downloadOutline,
  lockClosedOutline,
  lockOpenOutline,
  peopleOutline,
  personOutline,
  pricetagOutline,
  schoolOutline,
  trashOutline
} from 'ionicons/icons';
import { AccessMode, Area, FundingCategory, ProjectDto, ProjectFileEntity, ProjectInstitutionViewDto } from '../api/models';
import { AreasApiService } from '../api/areas-api.service';
import { FundingProgramsApiService } from '../api/funding-programs-api.service';
import { InstitutionsApiService } from '../api/institutions-api.service';
import { ProjectFilesApiService } from '../api/project-files-api.service';
import { ProjectsApiService } from '../api/projects-api.service';
import { AdminPinDialogComponent } from '../shared/admin-pin-dialog/admin-pin-dialog.component';

@Component({
  selector: 'app-mis-proyectos',
  templateUrl: './mis-proyectos.page.html',
  styleUrls: ['./mis-proyectos.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonMenuButton,
    IonTitle,
    IonContent,
    IonButton,
    IonCard,
    IonCardTitle,
    IonCardContent,
    IonIcon,    IonModal,
    IonText,
    AdminPinDialogComponent,
  ]
})
export class MisProyectosPage implements OnInit {
  projects: ProjectDto[] = [];
  areasCatalog: Area[] = [];
  institutionNameById = new Map<number, string>();
  selectedProject: ProjectDto | null = null;
  showDetailsModal = false;
  projectFiles: ProjectFileEntity[] = [];
  loadingProjectFiles = false;
  projectFilesError = '';
  downloadingFileId: number | null = null;
  downloadFileError = '';
  projectToDelete: ProjectDto | null = null;
  loading = false;
  errorMessage = '';
  viewingUserId: number | null = null;
  viewingUserName = '';
  showDeleteModal = false;
  private lastRefreshNavigationId = 0;

  constructor(
    private readonly alertController: AlertController,
    private readonly projectsApi: ProjectsApiService,
    private readonly areasApi: AreasApiService,
    private readonly fundingProgramsApi: FundingProgramsApiService,
    private readonly institutionsApi: InstitutionsApiService,
    private readonly projectFilesApi: ProjectFilesApiService,
    private readonly router: Router,
    private readonly route: ActivatedRoute
  ) {
    addIcons({
      addOutline,
      createOutline,
      trashOutline,
      documentTextOutline,
      briefcaseOutline,
      checkmarkCircleOutline,
      closeCircleOutline,
      closeOutline,
      downloadOutline,
      lockClosedOutline,
      lockOpenOutline,
      pricetagOutline,
      calendarOutline,
      schoolOutline,
      cashOutline,
      peopleOutline,
      personOutline
    });
  }

  async ngOnInit(): Promise<void> {
    this.configureViewModeFromRoute();
    await Promise.all([this.loadProjects(), this.loadAreasCatalog(), this.loadInstitutionsCatalog()]);
  }

  async ionViewWillEnter(): Promise<void> {
    const navigationState = window.history.state as { refreshProjects?: boolean; navigationId?: number } | null;
    const navigationId = Number(navigationState?.navigationId ?? 0);
    if (!navigationState?.refreshProjects || navigationId === this.lastRefreshNavigationId) {
      return;
    }

    this.lastRefreshNavigationId = navigationId;
    await this.loadProjects();
  }

  get isViewingAnotherUserProjects(): boolean {
    return this.viewingUserId !== null;
  }

  getAccessLabel(mode: AccessMode): string {
    return mode === AccessMode.PUBLIC ? 'Público' : 'Bajo petición';
  }

  getGrantedLabel(value: boolean): string {
    return value ? 'Si' : 'No';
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
        const institutionName = String(item.institutionName ?? '').trim() || fallbackName || 'Institucion no disponible';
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

  areasText(project: ProjectDto): string {
    const names = this.areaNames(project);
    if (names.length) {
      return names.join(', ');
    }
    return project.areaIds?.length ? 'Areas no disponibles' : 'Sin areas';
  }

  areaNamesOrFallback(project: ProjectDto): string[] {
    const names = this.areaNames(project);
    return names.length ? names : ['Sin areas'];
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

    return ['Sin area'];
  }

  async confirmDelete(project: ProjectDto): Promise<void> {
    if (this.isViewingAnotherUserProjects) {
      this.projectToDelete = project;
      this.showDeleteModal = true;
      return;
    }

    this.projectToDelete = project;
    const alert = await this.alertController.create({
      header: '¿Eliminar proyecto?',
      message: `Se eliminará permanentemente el proyecto "${project.title}" y sus datos asociados.`,
      buttons: [
        {
          text: 'Cancelar',
          role: 'cancel',
          handler: () => {
            this.projectToDelete = null;
          }
        },
        {
          text: 'Eliminar',
          role: 'destructive',
          handler: () => {
            void this.handleDelete();
          }
        }
      ]
    });
    await alert.present();
  }

  closeDeleteModal(): void {
    this.showDeleteModal = false;
    this.projectToDelete = null;
  }

  async confirmDeleteWithPin(): Promise<void> {
    await this.handleDelete();
    this.showDeleteModal = false;
  }

  get deleteDialogDescription(): string {
    if (!this.projectToDelete) {
      return 'Esta accion no se puede deshacer.';
    }
    return `Vas a eliminar el proyecto "${this.projectToDelete.title}". Esta accion no se puede deshacer.`;
  }

  goToEdit(project: ProjectDto): void {
    if (!project.id) {
      return;
    }
    void this.router.navigate(['/app/editar-proyecto', project.id]);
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

  closeDetailsModal(): void {
    this.showDetailsModal = false;
    this.selectedProject = null;
    this.projectFiles = [];
    this.loadingProjectFiles = false;
    this.projectFilesError = '';
    this.downloadingFileId = null;
    this.downloadFileError = '';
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

  async downloadProjectFile(file: ProjectFileEntity): Promise<void> {
    if (!this.selectedProject?.id) {
      this.downloadFileError = 'No se pudo identificar el proyecto para descargar.';
      return;
    }

    const currentUserId = this.getCurrentUserId();
    this.downloadFileError = '';
    this.downloadingFileId = file.id;
    try {
      const blob = await firstValueFrom(
        this.projectFilesApi.downloadProjectFile(this.selectedProject.id, file.id, currentUserId)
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

  formatFileSize(bytes: number): string {
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(2)} MB`;
  }

  async handleDelete(): Promise<void> {
    if (!this.projectToDelete?.id) {
      return;
    }

    try {
      await firstValueFrom(this.projectsApi.delete(this.projectToDelete.id));
      await this.loadProjects();
    } catch {
      this.errorMessage = 'No se pudo eliminar el proyecto.';
    } finally {
      this.projectToDelete = null;
      this.showDeleteModal = false;
    }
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

  private async loadProjects(): Promise<void> {
    this.loading = true;
    this.errorMessage = '';
    try {
      const allProjects = await firstValueFrom(this.projectsApi.getAll());
      const targetUserId = this.viewingUserId ?? this.getCurrentUserId();
      this.projects = allProjects.filter((item) => item.ownerUserId === targetUserId);
      await this.hydrateRelatedData();
    } catch {
      this.errorMessage = 'No se pudieron cargar los proyectos.';
    } finally {
      this.loading = false;
    }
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

  private async hydrateRelatedData(): Promise<void> {
    let fundingById = new Map<number, ProjectDto['fundingProgram']>();
    try {
      const programs = await firstValueFrom(this.fundingProgramsApi.getAll());
      fundingById = new Map(programs.map((program) => [program.id, program]));
    } catch {
      fundingById = new Map();
    }

    await Promise.all(this.projects.map(async (project) => {
      if (!project.id) {
        return;
      }

      const details: Array<Promise<void>> = [];
      if (!project.institutions?.length) {
        details.push(
          firstValueFrom(this.projectsApi.getInstitutions(project.id)).then((institutions: ProjectInstitutionViewDto[]) => {
            project.institutions = institutions;
          }).catch(() => {
            project.institutions = [];
          })
        );
      }
      if (!project.areas?.length && !project.areaIds?.length) {
        details.push(
          firstValueFrom(this.projectsApi.getAreas(project.id)).then((areas: Area[]) => {
            project.areas = areas;
          }).catch(() => {
            project.areas = [];
          })
        );
      }

      if (project.fundingProgramId && !project.fundingProgram) {
        project.fundingProgram = fundingById.get(project.fundingProgramId) ?? null;
      }

      await Promise.all(details);
    }));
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

  private getCurrentUserId(): number {
    const raw = localStorage.getItem('currentUser');
    if (!raw) {
      return 0;
    }
    try {
      const parsed = JSON.parse(raw) as { id?: number | string };
      const id = Number(parsed.id);
      return Number.isFinite(id) ? id : 0;
    } catch {
      return 0;
    }
  }

  private configureViewModeFromRoute(): void {
    const userIdParam = this.route.snapshot.queryParamMap.get('userId');
    const userNameParam = this.route.snapshot.queryParamMap.get('userName');
    const parsedUserId = Number(userIdParam);
    this.viewingUserId = Number.isFinite(parsedUserId) && parsedUserId > 0 ? parsedUserId : null;
    this.viewingUserName = (userNameParam ?? '').trim();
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
      return 'No se encontraron archivos para este proyecto.';
    }
    if (error.status >= 500) {
      return `Error interno del servidor al ${action} archivos.`;
    }
    return `No se pudieron ${action} los archivos del proyecto.`;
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
