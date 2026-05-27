import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  AlertController,
  ToastController,
  IonBadge,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonMenuButton,
  IonModal,
  IonSelect,
  IonSelectOption,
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
  closeCircleOutline,
  closeOutline,
  createOutline,
  downloadOutline,
  eyeOutline,
  filterOutline,
  lockClosedOutline,
  lockOpenOutline,
  peopleOutline,
  personOutline,
  pricetagOutline,
  schoolOutline,
  searchOutline,
  trashOutline
} from 'ionicons/icons';
import { AccessMode, Area, FundingCategory, FundingProgramDto, ProjectDto, ProjectFileEntity } from '../api/models';
import { AccessRequestsApiService } from '../api/access-requests-api.service';
import { AreasApiService } from '../api/areas-api.service';
import { FundingProgramsApiService } from '../api/funding-programs-api.service';
import { InstitutionsApiService } from '../api/institutions-api.service';
import { ProjectFilesApiService } from '../api/project-files-api.service';
import { ProjectsApiService } from '../api/projects-api.service';
import { AdminPinDialogComponent } from '../shared/admin-pin-dialog/admin-pin-dialog.component';

type UserRole = 'admin' | 'user';

interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
}

@Component({
  selector: 'app-buscar-proyecto',
  templateUrl: './buscar-proyecto.page.html',
  styleUrls: ['./buscar-proyecto.page.scss'],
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
    IonCardTitle,
    IonCardContent,
    IonInput,
    IonButton,
    IonBadge,
    IonItem,
    IonLabel,
    IonSelect,
    IonSelectOption,
    IonIcon,
    IonModal,
    IonTextarea,
    IonText,
    AdminPinDialogComponent
  ]
})
export class BuscarProyectoPage implements OnInit {
  protected readonly fundingCategory = FundingCategory;

  user: User | null = null;
  allProjects: ProjectDto[] = [];
  filteredProjects: ProjectDto[] = [];
  years: number[] = [];
  areasCatalog: Area[] = [];
  fundingProgramById = new Map<number, FundingProgramDto>();
  institutionNameById = new Map<number, string>();
  selectedAreaIds: number[] = [];
  selectedFundingCategory: 'all' | FundingCategory = 'all';
  selectedConsortium: 'all' | 'individual' | 'consortium' = 'all';
  budgetMin: number | null = null;
  budgetMax: number | null = null;
  selectedEuActionType: 'all' | 'RIA' | 'IA' | 'CSA' | 'OTHER' = 'all';
  selectedEuStageModel: 'all' | 'SINGLE' | 'TWO' = 'all';
  euCallCodeFilter = '';
  euTopicCodeFilter = '';

  searchTerm = '';
  selectedYear = 'all';
  selectedGranted = 'all';
  selectedAccessMode = 'all';
  showFilters = false;

  selectedProject: ProjectDto | null = null;
  showDetailsModal = false;
  showAccessModal = false;
  showDeleteModal = false;
  accessReason = '';
  projectToDelete: ProjectDto | null = null;
  errorMessage = '';
  accessRequestMessage = '';
  accessRequestError = '';
  sendingAccessRequest = false;
  approvedAccessProjectIds = new Set<number>();
  pendingAccessProjectIds = new Set<number>();
  rejectedAccessProjectIds = new Set<number>();
  projectFiles: ProjectFileEntity[] = [];
  loadingProjectFiles = false;
  projectFilesError = '';
  downloadingFileId: number | null = null;
  downloadFileError = '';

  constructor(
    private readonly projectsApi: ProjectsApiService,
    private readonly areasApi: AreasApiService,
    private readonly fundingProgramsApi: FundingProgramsApiService,
    private readonly institutionsApi: InstitutionsApiService,
    private readonly projectFilesApi: ProjectFilesApiService,
    private readonly accessRequestsApi: AccessRequestsApiService,
    private readonly alertController: AlertController,
    private readonly router: Router,
    private readonly toastController: ToastController
  ) {
    addIcons({
      'search-outline': searchOutline,
      'filter-outline': filterOutline,
      'eye-outline': eyeOutline,
      'download-outline': downloadOutline,
      'close-outline': closeOutline,
      'create-outline': createOutline,
      'trash-outline': trashOutline,
      'checkmark-circle-outline': checkmarkCircleOutline,
      'close-circle-outline': closeCircleOutline,
      'lock-closed-outline': lockClosedOutline,
      'lock-open-outline': lockOpenOutline,
      'pricetag-outline': pricetagOutline,
      'calendar-outline': calendarOutline,
      'school-outline': schoolOutline,
      'briefcase-outline': briefcaseOutline,
      'cash-outline': cashOutline,
      'person-outline': personOutline,
      'people-outline': peopleOutline
    });
  }

  async ngOnInit(): Promise<void> {
    this.user = this.getCurrentUser();
    await Promise.all([
      this.loadProjects(),
      this.loadAreasCatalog(),
      this.loadInstitutionsCatalog(),
      this.loadFundingProgramsCatalog(),
      this.loadAccessStatuses()
    ]);
  }

  get activeFiltersCount(): number {
    return (
      (this.selectedYear !== 'all' ? 1 : 0) +
      (this.selectedGranted !== 'all' ? 1 : 0) +
      (this.selectedAccessMode !== 'all' ? 1 : 0) +
      (this.selectedAreaIds.length > 0 ? 1 : 0) +
      (this.selectedFundingCategory !== 'all' ? 1 : 0) +
      (this.selectedConsortium !== 'all' ? 1 : 0) +
      (this.budgetMin !== null ? 1 : 0) +
      (this.budgetMax !== null ? 1 : 0) +
      (this.hasEuFiltersActive() ? 1 : 0)
    );
  }

  get showEuFilters(): boolean {
    if (this.selectedFundingCategory === FundingCategory.EU) {
      return true;
    }
    return this.showFilters
      && this.selectedFundingCategory === 'all'
      && this.allProjects.some((project) => this.isEuProject(project));
  }

  applyFilters(): void {
    const term = this.searchTerm.trim().toLowerCase();

    this.filteredProjects = this.allProjects.filter((project) => {
      const authorsText = (project.authorsText ?? '').toLowerCase();
      const authorItems = (project.authors ?? []).map((author) => author.toLowerCase());
      const institutionsText = this.institutionsText(project).toLowerCase();
      const matchesSearch =
        !term ||
        project.title.toLowerCase().includes(term) ||
        (project.abstractText ?? '').toLowerCase().includes(term) ||
        (project.fundingProgram?.name.toLowerCase().includes(term) ?? false) ||
        authorsText.includes(term) ||
        authorItems.some((author) => author.includes(term)) ||
        institutionsText.includes(term);

      const matchesYear = this.selectedYear === 'all' || project.requestYear.toString() === this.selectedYear;
      const matchesGranted =
        this.selectedGranted === 'all' ||
        (this.selectedGranted === 'true' && project.isGranted) ||
        (this.selectedGranted === 'false' && !project.isGranted);
      const matchesAccess =
        this.selectedAccessMode === 'all' ||
        (this.selectedAccessMode === 'PUBLIC' && project.accessMode === AccessMode.PUBLIC) ||
        (this.selectedAccessMode === 'REQUEST' && project.accessMode === AccessMode.REQUEST);
      const matchesAreas = this.matchesAreaFilter(project);
      const matchesFundingCategory = this.matchesFundingCategoryFilter(project);
      const matchesConsortium =
        this.selectedConsortium === 'all' ||
        (this.selectedConsortium === 'consortium' && !!project.isConsortium) ||
        (this.selectedConsortium === 'individual' && !project.isConsortium);
      const matchesBudget = this.matchesBudgetFilter(project);
      const matchesEu = this.matchesEuFilters(project);

      return (
        matchesSearch &&
        matchesYear &&
        matchesGranted &&
        matchesAccess &&
        matchesAreas &&
        matchesFundingCategory &&
        matchesConsortium &&
        matchesBudget &&
        matchesEu
      );
    });
  }

  toggleFilters(): void {
    this.showFilters = !this.showFilters;
  }

  clearFilters(): void {
    this.searchTerm = '';
    this.selectedYear = 'all';
    this.selectedGranted = 'all';
    this.selectedAccessMode = 'all';
    this.selectedAreaIds = [];
    this.selectedFundingCategory = 'all';
    this.selectedConsortium = 'all';
    this.budgetMin = null;
    this.budgetMax = null;
    this.selectedEuActionType = 'all';
    this.selectedEuStageModel = 'all';
    this.euCallCodeFilter = '';
    this.euTopicCodeFilter = '';
    this.applyFilters();
  }

  onAreaFilterChange(): void {
    this.selectedAreaIds = (this.selectedAreaIds ?? []).map((id) => Number(id)).filter((id) => Number.isFinite(id));
    this.applyFilters();
  }

  onBudgetMinChange(value: string | number | null | undefined): void {
    this.budgetMin = this.parseBudgetFilterValue(value);
    this.applyFilters();
  }

  onBudgetMaxChange(value: string | number | null | undefined): void {
    this.budgetMax = this.parseBudgetFilterValue(value);
    this.applyFilters();
  }

  async handleViewProject(project: ProjectDto): Promise<void> {
    this.selectedProject = await this.getFreshProject(project);
    await this.hydrateProjectDetails(this.selectedProject);
    this.showDetailsModal = true;
  }

  async onProjectOpenRequested(project: ProjectDto): Promise<void> {
    if (this.shouldBlockPrivateDetails(project)) {
      await this.presentPrivateProjectAlert(project);
      return;
    }
    await this.handleViewProject(project);
  }

  isOwnProject(project: ProjectDto): boolean {
    if (!this.user || !project.ownerUserId) {
      return false;
    }
    return Number(project.ownerUserId) === Number(this.user.id);
  }

  handleDownload(project: ProjectDto): void {
    if (this.isOwnProject(project)) {
      return;
    }

    if (project.accessMode === AccessMode.PUBLIC || this.hasApprovedAccess(project)) {
      void this.handleViewProject(project);
      return;
    }

    this.selectedProject = project;
    this.accessRequestMessage = '';
    this.accessRequestError = '';
    this.showAccessModal = true;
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

  closeAccessModal(): void {
    this.showAccessModal = false;
    this.selectedProject = null;
    this.accessReason = '';
    this.accessRequestError = '';
    this.accessRequestMessage = '';
    this.sendingAccessRequest = false;
  }

  openDeleteModal(project: ProjectDto): void {
    if (!this.user) {
      return;
    }

    const canDelete = this.user.role === 'admin' || this.isOwnProject(project);
    if (!canDelete) {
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
      await this.loadProjects();
      this.closeDeleteModal();
    } catch {
      this.errorMessage = 'No se pudo eliminar el proyecto.';
    }
  }

  async goToEdit(project: ProjectDto): Promise<void> {
    if (!project.id || !this.isOwnProject(project)) {
      return;
    }

    const projectId = Number(project.id);
    this.closeDetailsModal();
    await new Promise((resolve) => setTimeout(resolve, 50));
    await this.router.navigate(['/app/editar-proyecto', projectId]);
  }

  async confirmDeleteFromDetails(project: ProjectDto): Promise<void> {
    if (!project.id) {
      return;
    }

    this.closeDetailsModal();

    const alert = await this.alertController.create({
      header: '¿Eliminar proyecto?',
      message: `Se eliminará permanentemente el proyecto "${project.title}".`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Eliminar',
          role: 'destructive',
          handler: () => {
            this.openDeleteModal(project);
          }
        }
      ]
    });
    await alert.present();
  }

  get deleteDialogDescription(): string {
    if (!this.projectToDelete) {
      return 'Esta acción no se puede deshacer.';
    }

    return `Vas a eliminar el proyecto "${this.projectToDelete.title}". Esta acción no se puede deshacer.`;
  }

  async submitAccessRequest(): Promise<void> {
    if (!this.selectedProject?.id || !this.user || !this.accessReason.trim()) {
      return;
    }

    const requestedProjectId = Number(this.selectedProject.id);
    this.sendingAccessRequest = true;
    this.accessRequestError = '';
    this.accessRequestMessage = '';

    try {
      await firstValueFrom(this.accessRequestsApi.createRequest({
        projectId: this.selectedProject.id,
        requesterUserId: this.user.id,
        reason: this.accessReason.trim()
      }));
      if (Number.isFinite(requestedProjectId)) {
        this.pendingAccessProjectIds.add(requestedProjectId);
        this.rejectedAccessProjectIds.delete(requestedProjectId);
        this.approvedAccessProjectIds.delete(requestedProjectId);
      }
      this.accessRequestMessage = 'Solicitud enviada correctamente.';
      await this.presentToast('Solicitud enviada correctamente.', 'success');
      this.closeAccessModal();
    } catch (error: unknown) {
      this.accessRequestError = this.mapHttpErrorToMessage(error);
      await this.presentToast(this.accessRequestError, 'danger');
    } finally {
      this.sendingAccessRequest = false;
    }
  }

  getProjectCountLabel(): string {
    const total = this.filteredProjects.length;
    const suffix = total === 1 ? '' : 's';
    return `${total} proyecto${suffix} encontrado${suffix}`;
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
        handler: () => this.handleDownload(project)
      });
    }

    const alert = await this.alertController.create({
      header: 'Proyecto privado',
      message,
      buttons
    });

    await alert.present();
  }

  grantedLabel(value: boolean): string {
    return value ? 'Si' : 'No';
  }

  institutionsText(project: ProjectDto): string {
    const institutions = project.institutions ?? [];
    if (!institutions.length) {
      return 'Institución no disponible';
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
      return project.authors.join(', ');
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

  euActionTypeText(project: ProjectDto): string {
    if (!project.euActionType) {
      return '-';
    }
    if (project.euActionType === 'OTHER') {
      return project.euActionTypeOther?.trim() || 'OTHER';
    }
    return project.euActionType;
  }

  private async loadProjects(): Promise<void> {
    this.errorMessage = '';
    try {
      this.allProjects = await firstValueFrom(this.projectsApi.getAll());
      this.attachFundingProgramsToProjects(this.allProjects);
      await Promise.all([
        this.hydrateInstitutionsForList(this.allProjects),
        this.hydrateAreasForList(this.allProjects)
      ]);
      this.years = Array.from(new Set(this.allProjects.map((p) => p.requestYear))).sort((a, b) => b - a);
      this.applyFilters();
    } catch {
      this.errorMessage = 'No se pudieron cargar los proyectos.';
      this.allProjects = [];
      this.filteredProjects = [];
    }
  }

  private async loadFundingProgramsCatalog(): Promise<void> {
    try {
      const programs = await firstValueFrom(this.fundingProgramsApi.getAll());
      this.fundingProgramById = new Map(programs.map((program) => [program.id, program]));
      this.attachFundingProgramsToProjects(this.allProjects);
      this.applyFilters();
    } catch {
      this.fundingProgramById = new Map<number, FundingProgramDto>();
    }
  }

  private attachFundingProgramsToProjects(projects: ProjectDto[]): void {
    if (!projects.length || this.fundingProgramById.size === 0) {
      return;
    }

    projects.forEach((project) => {
      if (project.fundingProgram || !project.fundingProgramId) {
        return;
      }
      project.fundingProgram = this.fundingProgramById.get(project.fundingProgramId) ?? null;
    });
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
      this.applyFilters();
    } catch {
      this.institutionNameById = new Map<number, string>();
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
  }

  private async hydrateInstitutionsForList(projects: ProjectDto[]): Promise<void> {
    await Promise.all(projects.map(async (project) => {
      if (!project.id || project.institutions?.length) {
        return;
      }
      try {
        project.institutions = await firstValueFrom(this.projectsApi.getInstitutions(project.id));
      } catch {
        project.institutions = [];
      }
    }));
  }

  private async hydrateAreasForList(projects: ProjectDto[]): Promise<void> {
    await Promise.all(projects.map(async (project) => {
      if (!project.id || project.areas?.length || project.areaIds?.length) {
        return;
      }
      try {
        project.areas = await firstValueFrom(this.projectsApi.getAreas(project.id));
      } catch {
        project.areas = [];
      }
    }));
  }

  private async hydrateProjectDetails(project: ProjectDto): Promise<void> {
    if (!project.id) {
      return;
    }

    const tasks: Array<Promise<void>> = [];
    if (project.fundingProgramId && !project.fundingProgram) {
      tasks.push(
        firstValueFrom(this.projectsApi.getFundingProgramById(project.fundingProgramId)).then((fundingProgram) => {
          project.fundingProgram = fundingProgram;
        }).catch(() => {
          project.fundingProgram = null;
        })
      );
    }

    tasks.push(
      firstValueFrom(this.projectsApi.getInstitutions(project.id)).then((institutions) => {
        project.institutions = institutions;
      }).catch(() => {
        project.institutions = [];
      })
    );
    tasks.push(
      firstValueFrom(this.projectsApi.getAreas(project.id)).then((areas) => {
        project.areas = areas;
        project.areaIds = areas.map((area) => area.id);
      }).catch(() => {
        project.areas = [];
        project.areaIds = [];
      })
    );

    await Promise.all(tasks);
    await this.loadProjectFiles(project.id);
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

  formatFileSize(bytes: number): string {
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(2)} MB`;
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

  private getCurrentUser(): User | null {
    const raw = localStorage.getItem('currentUser');
    if (!raw) {
      return null;
    }

    try {
      const user = JSON.parse(raw) as Partial<User>;
      if (typeof user.id === 'undefined' || !user.name || !user.email) {
        return null;
      }

      return {
        id: Number(user.id),
        name: user.name,
        role: this.toAppRole(user.role),
        email: user.email
      };
    } catch {
      return null;
    }
  }

  private toAppRole(role: unknown): UserRole {
    return String(role ?? '').toUpperCase() === 'ADMIN' ? 'admin' : 'user';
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

  private async presentToast(message: string, color: 'success' | 'danger'): Promise<void> {
    const toast = await this.toastController.create({
      message,
      color,
      duration: 2500,
      position: 'top'
    });
    await toast.present();
  }

  private parseBudgetFilterValue(value: string | number | null | undefined): number | null {
    if (value === null || typeof value === 'undefined' || value === '') {
      return null;
    }
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.round(parsed) : null;
  }

  private matchesAreaFilter(project: ProjectDto): boolean {
    if (!this.selectedAreaIds.length) {
      return true;
    }

    const projectAreaIds = this.getProjectAreaIds(project);
    if (!projectAreaIds.length) {
      return false;
    }

    const selectedIds = new Set(this.selectedAreaIds.map((id) => Number(id)));
    return projectAreaIds.some((id) => selectedIds.has(id));
  }

  private getProjectAreaIds(project: ProjectDto): number[] {
    if (project.areaIds?.length) {
      return project.areaIds.map((id) => Number(id)).filter((id) => Number.isFinite(id));
    }
    if (project.areas?.length) {
      return project.areas.map((area) => Number(area.id)).filter((id) => Number.isFinite(id));
    }
    return [];
  }

  private matchesFundingCategoryFilter(project: ProjectDto): boolean {
    if (this.selectedFundingCategory === 'all') {
      return true;
    }

    const category = project.fundingProgram?.category;
    if (!category) {
      return true;
    }

    return category === this.selectedFundingCategory;
  }

  hasEuFiltersActive(): boolean {
    return (
      !!this.euCallCodeFilter.trim() ||
      !!this.euTopicCodeFilter.trim() ||
      this.selectedEuActionType !== 'all' ||
      this.selectedEuStageModel !== 'all'
    );
  }

  private matchesEuFilters(project: ProjectDto): boolean {
    if (!this.showEuFilters) {
      return true;
    }

    const hasEuActive = this.hasEuFiltersActive();
    if (!hasEuActive) {
      return true;
    }

    const isEuProject = this.isEuProject(project);
    if (!isEuProject) {
      return false;
    }

    const callCodeFilter = this.euCallCodeFilter.trim().toLowerCase();
    const topicCodeFilter = this.euTopicCodeFilter.trim().toLowerCase();
    const projectCallCode = (project.euCallCode ?? '').trim().toLowerCase();
    const projectTopicCode = (project.euTopicCode ?? '').trim().toLowerCase();

    const matchesCallCode = !callCodeFilter || projectCallCode.startsWith(callCodeFilter);
    const matchesTopicCode = !topicCodeFilter || projectTopicCode.startsWith(topicCodeFilter);
    const matchesActionType =
      this.selectedEuActionType === 'all' || project.euActionType === this.selectedEuActionType;
    const matchesStageModel =
      this.selectedEuStageModel === 'all' || project.euStageModel === this.selectedEuStageModel;

    return matchesCallCode && matchesTopicCode && matchesActionType && matchesStageModel;
  }

  private matchesBudgetFilter(project: ProjectDto): boolean {
    if (this.budgetMin === null && this.budgetMax === null) {
      return true;
    }

    const comparableBudget = this.getComparableBudget(project);
    if (comparableBudget === null) {
      return false;
    }

    const matchesMin = this.budgetMin === null || comparableBudget >= this.budgetMin;
    const matchesMax = this.budgetMax === null || comparableBudget <= this.budgetMax;
    return matchesMin && matchesMax;
  }

  private getComparableBudget(project: ProjectDto): number | null {
    if (project.isConsortium && project.budgetTotal !== null && Number.isFinite(project.budgetTotal)) {
      return Number(project.budgetTotal);
    }
    if (Number.isFinite(project.budgetOwner)) {
      return Number(project.budgetOwner);
    }
    return null;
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

