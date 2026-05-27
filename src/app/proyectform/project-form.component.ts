import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, Input, OnChanges, OnDestroy, OnInit, SimpleChanges } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators
} from '@angular/forms';
import { Router } from '@angular/router';
import { Subscription, firstValueFrom } from 'rxjs';
import {
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonChip,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonSelect,
  IonSelectOption,
  IonText,
  IonTextarea,
  IonToggle
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { closeOutline, cloudUploadOutline } from 'ionicons/icons';
import { AreasApiService } from '../api/areas-api.service';
import { FundingProgramsApiService } from '../api/funding-programs-api.service';
import { InstitutionsApiService } from '../api/institutions-api.service';
import { ProjectFilesApiService } from '../api/project-files-api.service';
import { ProjectsApiService } from '../api/projects-api.service';
import {
  AccessMode,
  Area,
  FundingCategory,
  FundingProgramDto,
  Institution,
  ProjectFileEntity,
  ProjectEntityRequest,
  ProjectDto,
  ProjectFileRole,
  ProjectInstitution
} from '../api/models';

// Estado de una fila de instituciones en UI (formulario), no es una entidad de backend.
// Motivos:
// - institutionId puede ser null mientras el usuario no selecciona.
// - budgetInstitution se guarda como string porque viene de un input de texto.
// - luego se transforma al payload tipado (ProjectInstitution) antes de guardar.
interface InstitutionEntry {
  institutionId: number | null;
  country: string | null;
  budgetInstitution: string;
  isCoordinator: boolean;
}

@Component({
  selector: 'app-project-form',
  templateUrl: './project-form.component.html',
  styleUrls: ['./project-form.component.scss'],
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardContent,
    IonChip,
    IonIcon,
    IonItem,
    IonLabel,
    IonInput,
    IonTextarea,
    IonSelect,
    IonSelectOption,
    IonText,
    IonButton,
    IonToggle
  ]
})
export class ProjectFormComponent implements OnInit, OnChanges, OnDestroy {
  @Input() project?: ProjectDto;
  @Input() mode: 'add' | 'edit' = 'add';

  protected readonly accessMode = AccessMode;
  protected readonly fundingCategory = FundingCategory;
  protected readonly euActionTypes = ['RIA', 'IA', 'CSA', 'OTHER'] as const;
  protected readonly euStageModels = ['SINGLE', 'TWO'] as const;
  protected readonly startMonthOptions: Array<{ value: number; label: string }> = [
    { value: 1, label: 'Enero' },
    { value: 2, label: 'Febrero' },
    { value: 3, label: 'Marzo' },
    { value: 4, label: 'Abril' },
    { value: 5, label: 'Mayo' },
    { value: 6, label: 'Junio' },
    { value: 7, label: 'Julio' },
    { value: 8, label: 'Agosto' },
    { value: 9, label: 'Septiembre' },
    { value: 10, label: 'Octubre' },
    { value: 11, label: 'Noviembre' },
    { value: 12, label: 'Diciembre' }
  ];
  protected readonly startYearOptions: number[];
  private readonly defaultProjectFileRole: ProjectFileRole = 'PROPOSAL_SINGLE';
  protected readonly selectInterfaceOptions = { cssClass: 'project-boxed-select-alert' };

  private readonly fundingLabelMap: Record<FundingCategory, string> = {
    [FundingCategory.NATIONAL]: 'Nacional',
    [FundingCategory.EU]: 'Internacional - UE',
    [FundingCategory.INT_OTHER]: 'Internacional - Otros (no UE)',
    [FundingCategory.FOUNDATION]: 'Fundaciones',
    [FundingCategory.OTHER]: 'Otros'
  };

  form: FormGroup;
  newFundingProgramForm: FormGroup;

  fundingPrograms: FundingProgramDto[] = [];
  institutions: Institution[] = [];
  areas: Area[] = [];
  groups: string[] = [];
  selectedGroup = '';
  selectedAreaIds: number[] = [];
  authorEntries: string[] = [''];
  institutionEntries: InstitutionEntry[] = [this.createEmptyInstitutionEntry()];

  proposalSingleFile: File | null = null;
  proposalStage1File: File | null = null;
  proposalStage2File: File | null = null;
  additionalFiles: File[] = [];
  uploadedProjectFiles: ProjectFileEntity[] = [];

  showCreateFundingProgram = false;
  createInstitutionIndex: number | null = null;
  newInstitution = { name: '', country: '' };

  loading = false;
  saving = false;
  areasLoading = false;
  areasLoadError = false;
  areasLoadErrorMessage = '';
  errorMessage = '';
  validationError = '';
  submitAttempted = false;
  removingFileIds: number[] = [];
  private fallbackProjectId: number | null = null;
  private initialInstitutionsSignature = '';
  private readonly subscriptions: Subscription[] = [];

  // ===== Inicialización de formularios =====
  // Aquí se define el estado inicial y validaciones base.
  constructor(
    private readonly fb: FormBuilder,
    private readonly router: Router,
    private readonly projectsApi: ProjectsApiService,
    private readonly projectFilesApi: ProjectFilesApiService,
    private readonly fundingProgramsApi: FundingProgramsApiService,
    private readonly institutionsApi: InstitutionsApiService,
    private readonly areasApi: AreasApiService
  ) {
    addIcons({
      'cloud-upload-outline': cloudUploadOutline,
      'close-outline': closeOutline
    });

    const currentYear = new Date().getFullYear();
    this.form = this.fb.group({
      title: ['', [this.requiredTrimmedValidator()]],
      abstractText: ['', [this.requiredTrimmedValidator()]],
      requestYear: [currentYear, [Validators.required, Validators.min(1900), Validators.max(2100)]],
      startMonth: [null as number | null, [Validators.required, Validators.min(1), Validators.max(12)]],
      startYear: [null as number | null, [Validators.required, Validators.min(1900), Validators.max(2100)]],
      accessMode: [AccessMode.PUBLIC, [Validators.required]],
      isGranted: [false],
      budgetOwner: ['', [Validators.required, Validators.min(0)]],
      budgetTotal: ['', [Validators.min(0)]],
      fundingScope: ['NATIONAL'],
      internationalSubtype: ['EU'],
      fundingProgramId: [null as number | null, [Validators.required]],
      euCallName: [''],
      euCallCode: [''],
      euTopicTitle: [''],
      euTopicCode: [''],
      euTopicUrl: [''],
      euActionType: [null as 'RIA' | 'IA' | 'CSA' | 'OTHER' | null],
      euActionTypeOther: [''],
      euStageModel: [null as 'SINGLE' | 'TWO' | null],
      selectedAreaIds: [[] as number[], [this.minArrayLengthValidator(1)]],
      authors: [[''] as string[], [this.nonEmptyStringArrayValidator()]]
    });

    this.newFundingProgramForm = this.fb.group({
      name: [''],
      url: ['']
    });

    this.startYearOptions = Array.from({ length: 31 }, (_, index) => currentYear - 10 + index);
  }

  // ===== Ciclo de vida =====
  // Carga catálogos, datos iniciales y sincroniza validaciones dependientes.
  async ngOnInit(): Promise<void> {
    this.setupConditionalValidationSubscriptions();
    await this.loadCatalogs();
    this.loadProjectData();
    if (!this.project) {
      this.authorEntries = [this.getDefaultAuthor()];
      this.syncAuthorsControl();
    }
    this.syncSelectedAreasControl();
    this.applyConsortiumValidators();
    this.syncEuConditionalState();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['project'] && !changes['project'].firstChange) {
      this.loadProjectData();
    }
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach((subscription) => subscription.unsubscribe());
  }

  // ===== Getters de estado derivado =====
  // Simplifican la plantilla y centralizan reglas de lectura.
  get isConsortium(): boolean {
    return this.getValidInstitutionEntries().length > 1;
  }

  get fundingScope(): string {
    return String(this.form.controls['fundingScope'].value ?? 'NATIONAL');
  }

  get internationalSubtype(): string {
    return String(this.form.controls['internationalSubtype'].value ?? 'EU');
  }

  get euActionType(): 'RIA' | 'IA' | 'CSA' | 'OTHER' | null {
    return this.form.controls['euActionType'].value;
  }

  get euStageModel(): 'SINGLE' | 'TWO' | null {
    return this.form.controls['euStageModel'].value;
  }

  get filteredFundingPrograms(): FundingProgramDto[] {
    const effectiveCategory = this.getEffectiveProgramCategory();
    return this.fundingPrograms.filter((item) => item.category === effectiveCategory);
  }

  get selectedInstitutions(): Institution[] {
    const ids = this.getValidInstitutionEntries().map((entry) => entry.institutionId as number);
    return this.institutions.filter((item) => ids.includes(item.id));
  }

  get selectedFundingProgram(): FundingProgramDto | null {
    const selectedIdRaw = this.form.controls['fundingProgramId'].value;
    const selectedId = this.normalizeFundingProgramId(selectedIdRaw);
    if (selectedId === null) {
      return null;
    }
    return this.fundingPrograms.find((program) => program.id === selectedId) ?? null;
  }

  get areasBySelectedGroup(): Area[] {
    return this.areas.filter((area) => this.getAreaGroupName(area) === this.selectedGroup);
  }

  get isEuProgramSelected(): boolean {
    const selectedCategory = this.selectedFundingProgram?.category;
    if (selectedCategory) {
      return selectedCategory === FundingCategory.EU;
    }
    return this.getEffectiveProgramCategory() === FundingCategory.EU;
  }

  // ===== Eventos de UI (programas / EU / archivos) =====
  // Sincronizan cambios de interfaz con el estado del formulario.
  onFundingScopeChange(): void {
    if (this.fundingScope !== 'INTERNATIONAL') {
      this.form.patchValue({ internationalSubtype: 'EU' });
    }
    this.ensureProgramSelectionCompatibility();
  }

  onInternationalSubtypeChange(): void {
    this.ensureProgramSelectionCompatibility();
  }

  onFundingProgramChange(): void {
    this.toggleCreateFundingProgramBySelection();
    this.syncEuConditionalState();
  }

  onEuActionTypeChange(): void {
    this.syncEuConditionalState();
  }

  onEuStageModelChange(): void {
    if (this.euStageModel === 'SINGLE') {
      this.proposalStage1File = null;
      this.proposalStage2File = null;
    } else if (this.euStageModel === 'TWO') {
      this.proposalSingleFile = null;
    }
  }

  onProposalFileChange(event: Event, role: ProjectFileRole): void {
    const target = event.target as HTMLInputElement | null;
    const file = target?.files?.[0] ?? null;

    if (role === 'PROPOSAL_SINGLE') {
      this.proposalSingleFile = file;
      return;
    }
    if (role === 'PROPOSAL_STAGE1') {
      this.proposalStage1File = file;
      return;
    }
    this.proposalStage2File = file;
  }

  clearProposalFile(role: ProjectFileRole): void {
    if (role === 'PROPOSAL_SINGLE') {
      this.proposalSingleFile = null;
      this.resetFileInputValue('proposal-single-file');
      return;
    }
    if (role === 'PROPOSAL_STAGE1') {
      this.proposalStage1File = null;
      this.resetFileInputValue('proposal-stage1-file');
      return;
    }
    if (role === 'PROPOSAL_STAGE2') {
      this.proposalStage2File = null;
      this.resetFileInputValue('proposal-stage2-file');
    }
  }

  onAdditionalFilesChange(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    const files = target?.files ? Array.from(target.files) : [];
    this.additionalFiles = files;
  }

  removeAdditionalFile(index: number): void {
    this.additionalFiles = this.additionalFiles.filter((_, i) => i !== index);
  }

  private resetFileInputValue(inputId: string): void {
    if (typeof document === 'undefined') {
      return;
    }
    const fileInput = document.getElementById(inputId) as HTMLInputElement | null;
    if (fileInput) {
      fileInput.value = '';
    }
  }

  formatFileSize(bytes: number): string {
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(2)} MB`;
  }

  getEffectiveProgramCategory(): FundingCategory {
    if (this.fundingScope === 'NATIONAL') {
      return FundingCategory.NATIONAL;
    }
    if (this.fundingScope === 'FOUNDATION') {
      return FundingCategory.FOUNDATION;
    }
    if (this.fundingScope === 'OTHER') {
      return FundingCategory.OTHER;
    }
    if (this.internationalSubtype === 'EU') {
      return FundingCategory.EU;
    }

    return this.hasIntOtherCategory() ? FundingCategory.INT_OTHER : FundingCategory.OTHER;
  }

  getEffectiveProgramCategoryLabel(): string {
    return this.fundingLabelMap[this.getEffectiveProgramCategory()];
  }

  // ===== Áreas =====
  // Gestión de selección visual y sincronización con FormControl.
  toggleArea(areaId: number): void {
    if (this.selectedAreaIds.includes(areaId)) {
      this.selectedAreaIds = this.selectedAreaIds.filter((id) => id !== areaId);
      this.syncSelectedAreasControl(true);
      return;
    }
    this.selectedAreaIds = [...this.selectedAreaIds, areaId];
    this.syncSelectedAreasControl(true);
  }

  selectGroup(group: string): void {
    this.selectedGroup = group;
  }

  isAreaSelected(areaId: number): boolean {
    return this.selectedAreaIds.includes(areaId);
  }

  // ===== Autores =====
  // Se trabajan como lista editable en UI y se sincronizan con el control "authors".
  addAuthor(): void {
    this.authorEntries = [...this.authorEntries, ''];
    this.syncAuthorsControl();
  }

  removeAuthor(index: number): void {
    if (this.authorEntries.length <= 1) {
      return;
    }
    this.authorEntries = this.authorEntries.filter((_, i) => i !== index);
    this.syncAuthorsControl(true);
  }

  onAuthorInputChange(index: number, event: Event): void {
    const target = event.target as HTMLInputElement | null;
    const value = target?.value ?? '';
    this.authorEntries = this.authorEntries.map((entry, i) => (i === index ? value : entry));
    this.syncAuthorsControl(true);
  }

  isControlInvalid(controlName: string): boolean {
    const control = this.form.controls[controlName];
    if (!control) {
      return false;
    }
    return control.invalid && (control.touched || this.submitAttempted);
  }

  hasControlError(controlName: string, errorKey: string): boolean {
    const control = this.form.controls[controlName];
    if (!control) {
      return false;
    }
    return this.isControlInvalid(controlName) && control.hasError(errorKey);
  }

  // ===== Alta de programa de financiación =====
  // Crea programa en backend y lo selecciona automáticamente en el formulario.
  async createFundingProgram(): Promise<void> {
    this.errorMessage = '';
    const name = String(this.newFundingProgramForm.controls['name'].value ?? '').trim();
    if (!name) {
      this.validationError = 'El nombre del programa de financiacion es obligatorio.';
      return;
    }

    this.validationError = '';

    try {
      const requestedCategory = this.resolveCreateProgramCategory();
      const url = String(this.newFundingProgramForm.controls['url'].value ?? '').trim() || null;
      const createdByUserId = this.resolveOwnerUserId();
      if (createdByUserId === null) {
        this.validationError = 'No se pudo identificar el usuario para crear el programa de financiacion.';
        return;
      }
      const created = await firstValueFrom(this.fundingProgramsApi.create({
        category: requestedCategory,
        name,
        url,
        createdByUserId
      })).catch(async () => {
        if (requestedCategory === FundingCategory.INT_OTHER) {
          return firstValueFrom(this.fundingProgramsApi.create({
            category: FundingCategory.OTHER,
            name,
            url,
            createdByUserId
          }));
        }
        throw new Error('create funding program failed');
      });

      this.fundingPrograms = [...this.fundingPrograms, created].sort((a, b) => a.name.localeCompare(b.name));
      this.form.patchValue({ fundingProgramId: created.id });
      this.newFundingProgramForm.reset({ name: '', url: '' });
      this.showCreateFundingProgram = false;
      this.syncEuConditionalState();
    } catch {
      this.errorMessage = 'No se pudo crear el programa de financiacion.';
    }
  }

  // ===== Instituciones (UI de filas) =====
  // Este bloque gestiona altas/bajas/edición de filas de instituciones.
  addInstitutionEntry(): void {
    this.institutionEntries = [...this.institutionEntries, this.createEmptyInstitutionEntry()];
    this.normalizeCoordinatorSelection();
  }

  removeInstitutionEntry(index: number): void {
    if (this.institutionEntries.length <= 1) {
      return;
    }
    this.institutionEntries = this.institutionEntries.filter((_, i) => i !== index);
    this.normalizeCoordinatorSelection();
  }

  onInstitutionSelected(index: number, institutionIdValue: number | string | null): void {
    const institutionId = institutionIdValue === null ? null : Number(institutionIdValue);
    if (institutionId === null) {
      // Caso válido en UI: fila sin seleccionar todavía.
      this.institutionEntries[index] = {
        ...this.institutionEntries[index],
        institutionId: null
      };
      this.normalizeCoordinatorSelection();
      return;
    }
    this.selectInstitutionOnEntry(index, institutionId, false);
  }

  onInstitutionCountryInput(index: number, event: Event): void {
    const target = event.target as HTMLInputElement | null;
    const country = String(target?.value ?? '').trim();
    this.institutionEntries[index] = {
      ...this.institutionEntries[index],
      country: country || null
    };
  }

  onInstitutionBudgetInput(index: number, event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.institutionEntries[index] = {
      ...this.institutionEntries[index],
      budgetInstitution: String(target?.value ?? '').trim()
    };
  }

  markCoordinator(index: number): void {
    this.institutionEntries = this.institutionEntries.map((entry, i) => ({
      ...entry,
      isCoordinator: i === index
    }));
  }

  openCreateInstitution(index: number): void {
    this.createInstitutionIndex = index;
    this.newInstitution = {
      name: '',
      country: this.institutionEntries[index]?.country ?? ''
    };
  }

  async createInstitutionForEntry(index: number): Promise<void> {
    this.errorMessage = '';
    const name = String(this.newInstitution.name ?? '').trim();
    if (!name) {
      this.validationError = 'El nombre de la institucion es obligatorio.';
      return;
    }

    this.validationError = '';
    try {
      const created = await firstValueFrom(this.institutionsApi.create({
        name,
        country: String(this.newInstitution.country ?? '').trim() || null
      }));
      this.institutions = [
        ...this.institutions.filter((institution) => institution.id !== created.id),
        created
      ].sort((a, b) => a.name.localeCompare(b.name));
      this.selectInstitutionOnEntry(index, created.id, true);
      this.resetCreateInstitutionState();
    } catch (error: unknown) {
      if (error instanceof HttpErrorResponse && error.status === 409) {
        // 409: la institución ya existe. Intentamos recuperarla del catálogo y seleccionarla.
        await this.handleInstitutionConflict(name, index);
        return;
      }
      this.errorMessage = this.getInstitutionCreateErrorMessage(error);
    }
  }

  // ===== Submit principal =====
  // Flujo:
  // 1) valida formulario + reglas negocio
  // 2) guarda proyecto
  // 3) guarda ficheros EU (si aplica)
  // 4) guarda áreas
  // 5) guarda instituciones
  handleSubmit(): void {
    this.errorMessage = '';
    this.validationError = '';
    this.submitAttempted = true;
    this.form.markAllAsTouched();
    this.syncSelectedAreasControl(true);
    this.syncAuthorsControl(true);

    if (this.form.invalid) {
      this.validationError = 'Revisa los campos obligatorios.';
      return;
    }

    const euFilesValidation = this.validateEuFiles();
    if (euFilesValidation) {
      this.validationError = euFilesValidation;
      return;
    }

    const institutionsValidation = this.validateInstitutionEntries();
    if (institutionsValidation) {
      this.validationError = institutionsValidation;
      return;
    }

    const requestYear = Number(this.form.controls['requestYear'].value);
    const budgetOwner = Number(this.form.controls['budgetOwner'].value);
    const budgetTotal = this.isConsortium ? Number(this.form.controls['budgetTotal'].value) : null;
    const fundingProgramIdRaw = this.form.controls['fundingProgramId'].value;
    const fundingProgramId = this.normalizeFundingProgramId(fundingProgramIdRaw);
    const authorsText = this.getAuthorsText();
    const isEuProgram = this.isEuProgramSelected;
    const ownerUserId = this.resolveOwnerUserId();
    const startDate = this.buildStartDatePayload();

    if (ownerUserId === null) {
      this.validationError = 'No se pudo identificar el usuario propietario del proyecto.';
      return;
    }

    const projectPayload: ProjectEntityRequest = {
      id: this.project?.id ?? null,
      ownerUserId,
      title: String(this.form.controls['title'].value ?? '').trim(),
      abstractText: String(this.form.controls['abstractText'].value ?? '').trim() || null,
      isConsortium: this.isConsortium,
      accessMode: String(this.form.controls['accessMode'].value ?? ''),
      requestYear,
      startDate,
      isGranted: !!this.form.controls['isGranted'].value,
      budgetOwner,
      budgetTotal,
      fundingProgramId,
      euCallName: isEuProgram ? (String(this.form.controls['euCallName'].value ?? '').trim() || null) : null,
      euCallCode: isEuProgram ? (String(this.form.controls['euCallCode'].value ?? '').trim() || null) : null,
      euTopicTitle: isEuProgram ? (String(this.form.controls['euTopicTitle'].value ?? '').trim() || null) : null,
      euTopicCode: isEuProgram ? (String(this.form.controls['euTopicCode'].value ?? '').trim() || null) : null,
      euTopicUrl: isEuProgram ? (String(this.form.controls['euTopicUrl'].value ?? '').trim() || null) : null,
      euActionType: isEuProgram ? (this.euActionType ?? null) : null,
      euActionTypeOther: isEuProgram && this.euActionType === 'OTHER'
        ? (String(this.form.controls['euActionTypeOther'].value ?? '').trim() || null)
        : null,
      euStageModel: isEuProgram ? (this.euStageModel ?? null) : null,
      authorsText,
      createdAt: this.project?.createdAt ?? null,
      updatedAt: this.project?.updatedAt ?? null,
      deletedAt: this.project?.deletedAt ?? null
    };

    this.saving = true;
    this.loading = true;

    const updateId = this.project?.id ?? this.fallbackProjectId;
    const saveRequest$ = this.mode === 'edit' && updateId
      ? this.projectsApi.update(updateId, projectPayload)
      : this.projectsApi.create(projectPayload);

    saveRequest$.subscribe({
      next: (savedProject) => {
        const projectId = savedProject.id;
        if (!projectId) {
          this.errorMessage = 'No se pudo guardar el proyecto. Falta el identificador.';
          this.saving = false;
          this.loading = false;
          return;
        }

        this.fallbackProjectId = projectId;
        const postSaveState = {
          areasSaveFailed: false,
          institutionsSaveFailed: false,
          filesSaveFailed: false
        };
        this.handlePostSave(projectId, isEuProgram, postSaveState);
      },
      error: (error: unknown) => {
        this.errorMessage = this.getSubmitErrorMessage(error);
        this.saving = false;
        this.loading = false;
      }
    });
  }

  cancel(): void {
    void this.router.navigate(['/app/mis-proyectos'], { state: { refreshProjects: true } });
  }

  // ===== Post-guardado por fases =====
  // Se separa para permitir manejo de errores parciales sin perder el proyecto principal.
  private handlePostSave(
    projectId: number,
    isEuProgram: boolean,
    state: { areasSaveFailed: boolean; institutionsSaveFailed: boolean; filesSaveFailed: boolean }
  ): void {
    if (!isEuProgram && this.additionalFiles.length === 0) {
      this.saveAreas(projectId, state);
      return;
    }

    void this.uploadProjectFiles(projectId, isEuProgram).then(() => {
      this.saveAreas(projectId, state);
    }).catch((error: unknown) => {
      state.filesSaveFailed = true;
      this.errorMessage = this.getProjectFilesErrorMessage(error);
      this.saveAreas(projectId, state);
    });
  }

  private saveAreas(
    projectId: number,
    state: { areasSaveFailed: boolean; institutionsSaveFailed: boolean; filesSaveFailed: boolean }
  ): void {
    if (!this.selectedAreaIds.length) {
      this.saveInstitutions(projectId, state);
      return;
    }

    this.projectsApi.setAreas(projectId, this.selectedAreaIds).subscribe({
      next: () => this.saveInstitutions(projectId, state),
      error: () => {
        state.areasSaveFailed = true;
        this.errorMessage = 'Proyecto guardado pero no se pudieron guardar las areas';
        this.saveInstitutions(projectId, state);
      }
    });
  }

  private saveInstitutions(
    projectId: number,
    state: { areasSaveFailed: boolean; institutionsSaveFailed: boolean; filesSaveFailed: boolean }
  ): void {
    const institutionsPayload = this.buildProjectInstitutionsPayload();
    if (!institutionsPayload.length) {
      this.finishSubmit(state);
      return;
    }

    if (this.mode === 'edit' && this.initialInstitutionsSignature === this.serializeInstitutionsPayload(institutionsPayload)) {
      this.finishSubmit(state);
      return;
    }

    this.projectsApi.setInstitutions(projectId, institutionsPayload).subscribe({
      next: () => {
        this.initialInstitutionsSignature = this.serializeInstitutionsPayload(institutionsPayload);
        this.finishSubmit(state);
      },
      error: () => {
        state.institutionsSaveFailed = true;
        this.errorMessage = 'Proyecto guardado pero no se pudieron guardar las instituciones';
        this.finishSubmit(state);
      }
    });
  }

  private finishSubmit(state: { areasSaveFailed: boolean; institutionsSaveFailed: boolean; filesSaveFailed: boolean }): void {
    this.saving = false;
    this.loading = false;
    if (state.areasSaveFailed || state.institutionsSaveFailed) {
      return;
    }
    void this.router.navigate(['/app/mis-proyectos']);
  }

  // ===== Carga de catálogos =====
  // Programas + instituciones + áreas para poblar selects y chips.
  private async loadCatalogs(): Promise<void> {
    this.loading = true;
    this.errorMessage = '';
    let catalogError = false;

    try {
      const fundingPrograms = await firstValueFrom(this.fundingProgramsApi.getAll());
      this.fundingPrograms = [...fundingPrograms].sort((a, b) => a.name.localeCompare(b.name));
    } catch {
      catalogError = true;
    }

    try {
      const institutions = await firstValueFrom(this.institutionsApi.getAll());
      this.institutions = [...institutions].sort((a, b) => a.name.localeCompare(b.name));
    } catch {
      catalogError = true;
    }

    await this.loadAreas();

    if (this.areasLoadError) {
      this.errorMessage = this.areasLoadErrorMessage || 'No se pudieron cargar areas.';
    } else if (catalogError) {
      this.errorMessage = 'No se pudieron cargar catalogos del formulario.';
    }

    this.loading = false;
  }

  // ===== Helpers de instituciones =====
  // Resolución de conflictos, selección segura y normalización de coordinador.
  private async handleInstitutionConflict(name: string, index: number): Promise<void> {
    try {
      let institution = this.findInstitutionByName(name);
      if (!institution) {
        const institutions = await firstValueFrom(this.institutionsApi.getAll());
        this.institutions = [...institutions].sort((a, b) => a.name.localeCompare(b.name));
        institution = this.findInstitutionByName(name);
      }
      if (!institution) {
        this.errorMessage = 'La institucion ya existe, pero no se pudo seleccionar.';
        return;
      }
      this.selectInstitutionOnEntry(index, institution.id, true);
      this.resetCreateInstitutionState();
    } catch (error: unknown) {
      this.errorMessage = this.getInstitutionCreateErrorMessage(error);
    }
  }

  private findInstitutionByName(name: string): Institution | null {
    const normalized = name.trim().toLowerCase();
    return this.institutions.find((institution) => institution.name.trim().toLowerCase() === normalized) ?? null;
  }

  private selectInstitutionOnEntry(index: number, institutionId: number, makeCoordinator: boolean): void {
    if (this.institutionEntries.some((entry, i) => i !== index && entry.institutionId === institutionId)) {
      // Evita inconsistencias: una misma institución no puede repetirse en el mismo proyecto.
      this.validationError = 'No puedes seleccionar la misma institucion dos veces.';
      return;
    }

    const selectedInstitution = this.institutions.find((institution) => institution.id === institutionId) ?? null;
    this.institutionEntries[index] = {
      ...this.institutionEntries[index],
      institutionId,
      country: this.institutionEntries[index].country ?? selectedInstitution?.country ?? null
    };
    this.validationError = '';
    if (makeCoordinator) {
      this.markCoordinator(index);
      return;
    }
    this.normalizeCoordinatorSelection();
  }

  resetCreateInstitutionState(): void {
    this.createInstitutionIndex = null;
    this.newInstitution = { name: '', country: '' };
  }

  private createEmptyInstitutionEntry(): InstitutionEntry {
    return {
      institutionId: null,
      country: null,
      budgetInstitution: '',
      isCoordinator: false
    };
  }

  private getValidInstitutionEntries(): InstitutionEntry[] {
    const seen = new Set<number>();
    return this.institutionEntries.filter((entry) => {
      if (entry.institutionId === null) {
        // Entradas sin seleccionar se ignoran en validación/payload.
        return false;
      }
      if (seen.has(entry.institutionId)) {
        // Duplicados se descartan para no enviar payload ambiguo al backend.
        return false;
      }
      seen.add(entry.institutionId);
      return true;
    });
  }

  private normalizeCoordinatorSelection(): void {
    const validIndexes = this.institutionEntries
      .map((entry, index) => ({ entry, index }))
      .filter(({ entry }) => entry.institutionId !== null)
      .map(({ index }) => index);

    const coordinatorIndex = validIndexes.length > 1
      ? validIndexes.find((index) => this.institutionEntries[index].isCoordinator) ?? validIndexes[0]
      : -1;

    // Regla de negocio:
    // - si hay más de una institución válida, exactamente una queda como coordinadora.
    // - si hay una o ninguna institución válida, ninguna queda como coordinadora.
    this.institutionEntries = this.institutionEntries.map((entry, index) => ({
      ...entry,
      isCoordinator: index === coordinatorIndex
    }));
    this.applyConsortiumValidators();
  }

  private validateInstitutionEntries(): string | null {
    if (!this.getValidInstitutionEntries().length) {
      return 'Debes seleccionar al menos una institucion.';
    }
    this.normalizeCoordinatorSelection();
    return null;
  }

  private getInstitutionCreateErrorMessage(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) {
      return 'No se pudo crear la institucion.';
    }
    if (error.status === 0) {
      return 'No se puede conectar con el servidor.';
    }
    if (error.status === 400) {
      return 'Datos de institucion invalidos.';
    }
    if (error.status >= 500) {
      return 'Error interno del servidor al crear la institucion.';
    }
    return 'No se pudo crear la institucion.';
  }

  async reloadAreas(): Promise<void> {
    await this.loadAreas();
    if (!this.areasLoadError && this.errorMessage.startsWith('No se pudieron cargar areas')) {
      this.errorMessage = '';
    }
  }

  // ===== Modo edición =====
  // Hidrata formulario y estados auxiliares a partir de un ProjectDto existente.
  private loadProjectData(): void {
    if (!this.project) {
      return;
    }

    this.form.patchValue({
      title: this.project.title ?? '',
      abstractText: this.project.abstractText ?? '',
      accessMode: this.project.accessMode ?? AccessMode.PUBLIC,
      requestYear: this.project.requestYear ?? new Date().getFullYear(),
      startMonth: null,
      startYear: null,
      isGranted: !!this.project.isGranted,
      budgetOwner: this.project.budgetOwner?.toString() ?? '',
      budgetTotal: this.project.budgetTotal?.toString() ?? '',
      fundingProgramId: this.project.fundingProgramId ?? null,
      fundingScope: 'NATIONAL',
      internationalSubtype: 'EU',
      euCallName: this.project.euCallName ?? '',
      euCallCode: this.project.euCallCode ?? '',
      euTopicTitle: this.project.euTopicTitle ?? '',
      euTopicCode: this.project.euTopicCode ?? '',
      euTopicUrl: this.project.euTopicUrl ?? '',
      euActionType: this.project.euActionType ?? null,
      euActionTypeOther: this.project.euActionTypeOther ?? '',
      euStageModel: this.project.euStageModel ?? null
    });
    this.hydrateStartDateControls(this.project.startDate ?? null);

    this.applyFundingScopeFromProject(this.project);

    const institutions = this.project.institutions ?? [];
    this.institutionEntries = institutions.length
      ? institutions.map((item) => ({
        institutionId: item.institutionId,
        country: item.institutionCountry
          ?? this.institutions.find((institution) => institution.id === item.institutionId)?.country
          ?? null,
        budgetInstitution: item.budgetInstitution !== null ? item.budgetInstitution.toString() : '',
        isCoordinator: !!item.isCoordinator
      }))
      : [this.createEmptyInstitutionEntry()];
    this.normalizeCoordinatorSelection();
    this.initialInstitutionsSignature = this.serializeInstitutionsPayload(this.buildProjectInstitutionsPayload());

    this.selectedAreaIds = this.project.areaIds ?? [];
    this.rebuildGroups();
    this.syncSelectedAreasControl();

    const authors = this.parseAuthorsFromProject(this.project);
    this.authorEntries = authors.length ? authors : [this.getDefaultAuthor()];
    this.syncAuthorsControl();

    void this.loadExistingProjectFiles(this.project.id ?? null);

    this.ensureProgramSelectionCompatibility();
    this.applyConsortiumValidators();
    this.syncEuConditionalState();
  }

  // Convierte estado UI (InstitutionEntry) a payload backend (ProjectInstitution).
  private buildProjectInstitutionsPayload(): ProjectInstitution[] {
    const validEntries = this.getValidInstitutionEntries();
    return validEntries.map((entry) => {
      const budget = String(entry.budgetInstitution ?? '').trim();
      const numericBudget = budget === '' ? null : Number(budget);
      return {
        institutionId: entry.institutionId as number,
        isCoordinator: validEntries.length === 1 ? false : !!entry.isCoordinator,
        // Input vacio => null; valor no numerico => null para evitar NaN en backend.
        budgetInstitution: numericBudget !== null && Number.isFinite(numericBudget) ? numericBudget : null
      };
    });
  }

  private serializeInstitutionsPayload(entries: ProjectInstitution[]): string {
    return JSON.stringify(
      [...entries]
        .map((entry) => ({
          institutionId: Number(entry.institutionId),
          isCoordinator: !!entry.isCoordinator,
          budgetInstitution: entry.budgetInstitution === null || entry.budgetInstitution === undefined
            ? null
            : Number(entry.budgetInstitution)
        }))
        .sort((a, b) => a.institutionId - b.institutionId)
    );
  }

  // ===== Suscripciones reactivas =====
  // Mantienen coherentes validaciones cuando cambia scope/programa/tipo EU.
  private setupConditionalValidationSubscriptions(): void {
    this.subscriptions.push(
      this.form.controls['fundingProgramId'].valueChanges.subscribe(() => this.syncEuConditionalState())
    );
    this.subscriptions.push(
      this.form.controls['fundingScope'].valueChanges.subscribe(() => this.syncEuConditionalState())
    );
    this.subscriptions.push(
      this.form.controls['internationalSubtype'].valueChanges.subscribe(() => this.syncEuConditionalState())
    );
    this.subscriptions.push(
      this.form.controls['euActionType'].valueChanges.subscribe(() => this.syncEuConditionalState())
    );
    this.applyConsortiumValidators();
  }

  private applyConsortiumValidators(): void {
    const budgetTotalControl = this.form.controls['budgetTotal'];

    if (this.isConsortium) {
      budgetTotalControl.setValidators([Validators.required, Validators.min(0)]);
    } else {
      budgetTotalControl.clearValidators();
      this.form.patchValue({ budgetTotal: '' }, { emitEvent: false });
    }

    budgetTotalControl.updateValueAndValidity({ emitEvent: false });
    this.form.updateValueAndValidity({ emitEvent: false });
  }

  private syncSelectedAreasControl(markTouched = false): void {
    const control = this.form.controls['selectedAreaIds'];
    control.setValue([...this.selectedAreaIds], { emitEvent: false });
    control.updateValueAndValidity({ emitEvent: false });
    if (markTouched || this.submitAttempted) {
      control.markAsTouched();
    }
  }

  private syncAuthorsControl(markTouched = false): void {
    const control = this.form.controls['authors'];
    control.setValue([...this.authorEntries], { emitEvent: false });
    control.updateValueAndValidity({ emitEvent: false });
    if (markTouched || this.submitAttempted) {
      control.markAsTouched();
    }
  }

  private validateEuFiles(): string {
    if (!this.isEuProgramSelected) {
      return '';
    }
    if (this.euStageModel === 'SINGLE' && !this.hasSingleProposalAvailable()) {
      return 'Debes subir la propuesta.';
    }
    if (this.euStageModel === 'TWO' && !this.hasTwoStageProposalsAvailable()) {
      return 'Debes subir la propuesta de fase 1 y fase 2.';
    }
    return '';
  }

  private buildStartDatePayload(): string | null {
    const month = Number(this.form.controls['startMonth'].value);
    const year = Number(this.form.controls['startYear'].value);
    if (!Number.isFinite(month) || !Number.isFinite(year)) {
      return null;
    }
    if (month < 1 || month > 12) {
      return null;
    }
    if (year < 1900 || year > 2100) {
      return null;
    }
    const paddedMonth = String(month).padStart(2, '0');
    return `${year}-${paddedMonth}-01`;
  }

  private hydrateStartDateControls(startDate: string | null): void {
    if (!startDate) {
      return;
    }
    const match = startDate.trim().match(/^(\d{4})-(\d{2})/);
    if (!match) {
      return;
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
      return;
    }
    this.form.patchValue({
      startYear: year,
      startMonth: month
    }, { emitEvent: false });
  }

  hasSingleProposalAvailable(): boolean {
    return !!this.proposalSingleFile || this.hasUploadedFileRole('PROPOSAL_SINGLE');
  }

  hasTwoStageProposalsAvailable(): boolean {
    const hasStage1Proposal = !!this.proposalStage1File || this.hasUploadedFileRole('PROPOSAL_STAGE1');
    const hasStage2Proposal = !!this.proposalStage2File || this.hasUploadedFileRole('PROPOSAL_STAGE2');
    return hasStage1Proposal && hasStage2Proposal;
  }

  getUploadedFilesForRole(role: ProjectFileRole): ProjectFileEntity[] {
    return this.uploadedProjectFiles.filter((file) => file.fileRole === role);
  }

  getUploadedFilesForCurrentProject(): ProjectFileEntity[] {
    return [...this.uploadedProjectFiles];
  }

  isRemovingFile(fileId: number): boolean {
    return this.removingFileIds.includes(fileId);
  }

  async removeUploadedFile(file: ProjectFileEntity): Promise<void> {
    const projectId = this.project?.id ?? this.fallbackProjectId;
    if (!projectId || !file?.id) {
      this.errorMessage = 'No se pudo identificar el proyecto o archivo para eliminar.';
      return;
    }

    this.errorMessage = '';
    this.removingFileIds = [...this.removingFileIds, file.id];

    try {
      await firstValueFrom(this.projectFilesApi.deleteProjectFile(projectId, file.id));
      this.uploadedProjectFiles = this.uploadedProjectFiles.filter((item) => item.id !== file.id);
    } catch (error: unknown) {
      this.errorMessage = this.getProjectFilesDeleteErrorMessage(error);
    } finally {
      this.removingFileIds = this.removingFileIds.filter((id) => id !== file.id);
    }
  }

  // ===== Validadores personalizados =====
  private minArrayLengthValidator(min: number): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
      const value = control.value;
      if (!Array.isArray(value)) {
        return { minArrayLength: true };
      }
      return value.length >= min ? null : { minArrayLength: true };
    };
  }

  private nonEmptyStringArrayValidator(): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
      const value = control.value;
      if (!Array.isArray(value)) {
        return { authorsRequired: true };
      }
      const hasAtLeastOne = value.some((item: unknown) => !!String(item ?? '').trim());
      return hasAtLeastOne ? null : { authorsRequired: true };
    };
  }

  private requiredTrimmedValidator(): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
      const value = String(control.value ?? '').trim();
      return value ? null : { required: true };
    };
  }

  // ===== Conversión de autores =====
  private getAuthorsText(): string | null {
    const authors = this.authorEntries
      .map((entry) => String(entry ?? '').trim())
      .filter((item) => !!item);
    return authors.length ? authors.join(', ') : null;
  }

  private parseAuthorsFromText(value: string | null | undefined): string[] {
    if (!value) {
      return [];
    }
    return value.split(',').map((item) => item.trim()).filter((item) => !!item);
  }

  private parseAuthorsFromProject(project: ProjectDto): string[] {
    if (project.authors?.length) {
      const parsed = project.authors.map((author) => String(author ?? '').trim()).filter((author) => !!author);
      if (parsed.length) {
        return parsed;
      }
    }
    return this.parseAuthorsFromText(project.authorsText);
  }

  private getDefaultAuthor(): string {
    const authUserRaw = localStorage.getItem('auth_user');
    if (authUserRaw) {
      try {
        const authUser = JSON.parse(authUserRaw) as { fullName?: string; name?: string };
        const fullName = (authUser.fullName ?? authUser.name ?? '').trim();
        if (fullName) {
          return fullName;
        }
      } catch {
        // fallback below
      }
    }

    const currentUserRaw = localStorage.getItem('currentUser');
    if (!currentUserRaw) {
      return '';
    }
    try {
      const currentUser = JSON.parse(currentUserRaw) as { name?: string };
      return (currentUser.name ?? '').trim();
    } catch {
      return '';
    }
  }

  // ===== Contexto de usuario =====
  // Se usa para resolver ownerUserId y trazabilidad de creación.
  private resolveOwnerUserId(): number | null {
    if (this.project?.ownerUserId) {
      return this.project.ownerUserId;
    }

    const authUserRaw = localStorage.getItem('auth_user');
    if (authUserRaw) {
      try {
        const authUser = JSON.parse(authUserRaw) as { id?: number | string };
        const authUserId = Number(authUser.id);
        if (Number.isFinite(authUserId)) {
          return authUserId;
        }
      } catch {
        // fallback below
      }
    }

    const currentUserRaw = localStorage.getItem('currentUser');
    if (!currentUserRaw) {
      return null;
    }

    try {
      const currentUser = JSON.parse(currentUserRaw) as { id?: number | string };
      const currentUserId = Number(currentUser.id);
      return Number.isFinite(currentUserId) ? currentUserId : null;
    } catch {
      return null;
    }
  }

  // ===== Áreas: carga y mapeo =====
  private async loadAreas(): Promise<void> {
    this.areasLoading = true;
    this.areasLoadError = false;
    this.areasLoadErrorMessage = '';
    try {
      const areas = await firstValueFrom(this.areasApi.getAreas());
      this.areas = [...areas].sort((a, b) => a.name.localeCompare(b.name));
      this.rebuildGroups();
    } catch (error: unknown) {
      if (error instanceof HttpErrorResponse) {
        console.error('Error cargando areas', {
          status: error.status,
          url: error.url,
          error: error.error
        });
      } else {
        console.error('Error cargando areas', error);
      }
      this.areas = [];
      this.groups = [];
      this.selectedGroup = '';
      this.areasLoadError = true;
      this.areasLoadErrorMessage = '';
    } finally {
      this.areasLoading = false;
    }
  }

  private applyFundingScopeFromProject(project: ProjectDto): void {
    const category = project.fundingProgram?.category
      ?? this.fundingPrograms.find((program) => program.id === Number(project.fundingProgramId ?? 0))?.category;
    if (!category) {
      return;
    }

    if (category === FundingCategory.NATIONAL) {
      this.form.patchValue({ fundingScope: 'NATIONAL', internationalSubtype: 'EU' });
      return;
    }
    if (category === FundingCategory.EU) {
      this.form.patchValue({ fundingScope: 'INTERNATIONAL', internationalSubtype: 'EU' });
      return;
    }
    if (category === FundingCategory.INT_OTHER) {
      this.form.patchValue({ fundingScope: 'INTERNATIONAL', internationalSubtype: 'OTHER' });
      return;
    }
    if (category === FundingCategory.FOUNDATION) {
      this.form.patchValue({ fundingScope: 'FOUNDATION', internationalSubtype: 'EU' });
      return;
    }
    this.form.patchValue({ fundingScope: 'OTHER', internationalSubtype: 'EU' });
  }

  private rebuildGroups(): void {
    const normalizedGroups = this.areas
      .map((area) => this.getAreaGroupName(area))
      .filter((group, index, all) => all.indexOf(group) === index)
      .sort((a, b) => a.localeCompare(b));

    this.groups = normalizedGroups;
    if (!this.groups.length) {
      this.selectedGroup = '';
      return;
    }

    if (!this.groups.includes(this.selectedGroup)) {
      this.selectedGroup = this.groups[0];
    }
  }

  private getAreaGroupName(area: Area): string {
    return area.groupName.trim();
  }

  private hasIntOtherCategory(): boolean {
    return this.fundingPrograms.some((program) => program.category === FundingCategory.INT_OTHER);
  }

  private resolveCreateProgramCategory(): FundingCategory {
    return this.getEffectiveProgramCategory();
  }

  private ensureProgramSelectionCompatibility(): void {
    const selectedProgramId = this.form.controls['fundingProgramId'].value as number | null;
    if (!selectedProgramId) {
      this.syncEuConditionalState();
      return;
    }

    const selectedProgramIdNumber = Number(selectedProgramId);
    const existsInCatalog = this.fundingPrograms.some((program) => program.id === selectedProgramIdNumber);
    if (!existsInCatalog) {
      this.form.patchValue({ fundingProgramId: null });
    }
    this.syncEuConditionalState();
  }

  private normalizeFundingProgramId(value: unknown): number | null {
    if (value === null || value === undefined || value === '') {
      return null;
    }
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  private toggleCreateFundingProgramBySelection(): void {
    const selectedProgram = this.selectedFundingProgram;
    const isManualProgram = !!selectedProgram?.name && selectedProgram.name.toLowerCase().includes('manual');
    this.showCreateFundingProgram = isManualProgram;
  }

  private syncEuConditionalState(): void {
    const euCallNameControl = this.form.controls['euCallName'];
    const euCallCodeControl = this.form.controls['euCallCode'];
    const euTopicTitleControl = this.form.controls['euTopicTitle'];
    const euTopicCodeControl = this.form.controls['euTopicCode'];
    const euActionTypeControl = this.form.controls['euActionType'];
    const euActionTypeOtherControl = this.form.controls['euActionTypeOther'];
    const euStageModelControl = this.form.controls['euStageModel'];

    if (!this.isEuProgramSelected) {
      euCallNameControl.clearValidators();
      euCallCodeControl.clearValidators();
      euTopicTitleControl.clearValidators();
      euTopicCodeControl.clearValidators();
      euActionTypeControl.clearValidators();
      euActionTypeOtherControl.clearValidators();
      euStageModelControl.clearValidators();
      this.form.patchValue({
        euCallName: '',
        euCallCode: '',
        euTopicTitle: '',
        euTopicCode: '',
        euTopicUrl: '',
        euActionType: null,
        euActionTypeOther: '',
        euStageModel: null
      }, { emitEvent: false });
      euCallNameControl.updateValueAndValidity({ emitEvent: false });
      euCallCodeControl.updateValueAndValidity({ emitEvent: false });
      euTopicTitleControl.updateValueAndValidity({ emitEvent: false });
      euTopicCodeControl.updateValueAndValidity({ emitEvent: false });
      euActionTypeControl.updateValueAndValidity({ emitEvent: false });
      euActionTypeOtherControl.updateValueAndValidity({ emitEvent: false });
      euStageModelControl.updateValueAndValidity({ emitEvent: false });
      this.proposalSingleFile = null;
      this.proposalStage1File = null;
      this.proposalStage2File = null;
      this.form.updateValueAndValidity({ emitEvent: false });
      return;
    }

    euCallNameControl.setValidators([this.requiredTrimmedValidator()]);
    euCallCodeControl.setValidators([this.requiredTrimmedValidator()]);
    euTopicTitleControl.setValidators([this.requiredTrimmedValidator()]);
    euTopicCodeControl.setValidators([this.requiredTrimmedValidator()]);
    euActionTypeControl.setValidators([Validators.required]);
    euStageModelControl.setValidators([Validators.required]);

    if (this.euActionType !== 'OTHER') {
      euActionTypeOtherControl.clearValidators();
      this.form.patchValue({ euActionTypeOther: '' }, { emitEvent: false });
    } else {
      euActionTypeOtherControl.setValidators([this.requiredTrimmedValidator()]);
    }
    euCallNameControl.updateValueAndValidity({ emitEvent: false });
    euCallCodeControl.updateValueAndValidity({ emitEvent: false });
    euTopicTitleControl.updateValueAndValidity({ emitEvent: false });
    euTopicCodeControl.updateValueAndValidity({ emitEvent: false });
    euActionTypeControl.updateValueAndValidity({ emitEvent: false });
    euActionTypeOtherControl.updateValueAndValidity({ emitEvent: false });
    euStageModelControl.updateValueAndValidity({ emitEvent: false });

    // En modo UE las cargas van por fases; limpiamos archivos generales para evitar conflictos.
    this.additionalFiles = [];
    this.onEuStageModelChange();
    this.form.updateValueAndValidity({ emitEvent: false });
  }

  private hasUploadedFileRole(role: ProjectFileRole): boolean {
    return this.uploadedProjectFiles.some((file) => file.fileRole === role);
  }

  private async loadExistingProjectFiles(projectId: number | null): Promise<void> {
    if (!projectId || projectId <= 0) {
      this.uploadedProjectFiles = [];
      return;
    }
    try {
      this.uploadedProjectFiles = await firstValueFrom(this.projectFilesApi.getProjectFiles(projectId));
    } catch {
      this.uploadedProjectFiles = [];
    }
  }

  // ===== Ficheros y errores =====
  private async uploadProjectFiles(projectId: number, isEuProgram: boolean): Promise<void> {
    if (!Number.isFinite(Number(projectId)) || Number(projectId) <= 0) {
      throw new Error('No se pudo subir archivos: projectId inválido.');
    }

    const uploads: Array<Promise<unknown>> = [];

    if (isEuProgram) {
      if (this.euStageModel === 'SINGLE' && this.proposalSingleFile) {
        uploads.push(this.uploadFileWithFallbackRole(projectId, this.proposalSingleFile, 'PROPOSAL_SINGLE'));
      }

      if (this.euStageModel === 'TWO' && this.proposalStage1File && this.proposalStage2File) {
        uploads.push(this.uploadFileWithFallbackRole(projectId, this.proposalStage1File, 'PROPOSAL_STAGE1'));
        uploads.push(this.uploadFileWithFallbackRole(projectId, this.proposalStage2File, 'PROPOSAL_STAGE2'));
      }
    }

    if (!isEuProgram) {
      this.additionalFiles.forEach((file) => {
        uploads.push(this.uploadFileWithFallbackRole(projectId, file, this.defaultProjectFileRole));
      });
    }

    if (!uploads.length) {
      return;
    }

    await Promise.all(uploads);
    this.uploadedProjectFiles = await firstValueFrom(this.projectFilesApi.getProjectFiles(projectId));
    this.additionalFiles = [];
  }

  private async uploadFileWithFallbackRole(
    projectId: number,
    file: File,
    fileRole?: ProjectFileRole
  ): Promise<void> {
    if (!file) {
      throw new Error('No se ha seleccionado ningún archivo.');
    }
    await firstValueFrom(this.projectFilesApi.uploadProjectFile(projectId, file, fileRole));
  }

  private getProjectFilesErrorMessage(error: unknown): string {
    const backendMessage = this.extractBackendErrorMessage(error);
    if (!(error instanceof HttpErrorResponse)) {
      return backendMessage || 'Proyecto guardado, pero no se pudieron subir algunos archivos.';
    }
    if (error.status === 0) {
      return `Proyecto guardado, pero no se puede conectar con el servidor para subir archivos.${backendMessage ? ` Detalle: ${backendMessage}` : ''}`;
    }
    if (error.status === 400) {
      return `Error 400 al subir archivos.${backendMessage ? ` Detalle: ${backendMessage}` : ''}`;
    }
    if (error.status === 404) {
      return `Error 404 al subir archivos.${backendMessage ? ` Detalle: ${backendMessage}` : ''}`;
    }
    if (error.status === 403) {
      return `Error 403 al subir archivos.${backendMessage ? ` Detalle: ${backendMessage}` : ''}`;
    }
    if (error.status >= 500) {
      return `Error ${error.status} al subir archivos.${backendMessage ? ` Detalle: ${backendMessage}` : ''}`;
    }
    return `Error ${error.status} al subir archivos.${backendMessage ? ` Detalle: ${backendMessage}` : ''}`;
  }

  private getProjectFilesDeleteErrorMessage(error: unknown): string {
    const backendMessage = this.extractBackendErrorMessage(error);
    if (!(error instanceof HttpErrorResponse)) {
      return backendMessage || 'No se pudo eliminar el archivo.';
    }
    if (error.status === 0) {
      return `No se puede conectar con el servidor para eliminar el archivo.${backendMessage ? ` Detalle: ${backendMessage}` : ''}`;
    }
    if (error.status === 403) {
      return 'No tienes permisos para eliminar este archivo.';
    }
    if (error.status === 404) {
      return 'El archivo ya no existe o no fue encontrado.';
    }
    return `No se pudo eliminar el archivo.${backendMessage ? ` Detalle: ${backendMessage}` : ''}`;
  }

  private extractBackendErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const payload = error.error as unknown;
      if (typeof payload === 'string') {
        return payload.trim();
      }
      if (payload && typeof payload === 'object') {
        const asRecord = payload as Record<string, unknown>;
        const candidates = [asRecord['message'], asRecord['error'], asRecord['detail'], asRecord['title']];
        const firstText = candidates.find((value) => typeof value === 'string' && value.trim().length > 0);
        return typeof firstText === 'string' ? firstText.trim() : '';
      }
    }
    if (error instanceof Error) {
      return error.message;
    }
    return '';
  }

  private getSubmitErrorMessage(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) {
      return 'No se pudo guardar el proyecto. Revisa los datos e intenta de nuevo.';
    }

    if (error.status === 0) {
      return 'No se puede conectar con el servidor';
    }
    if (error.status === 400) {
      return 'Solicitud invalida. Revisa los datos enviados';
    }
    if (error.status === 401 || error.status === 403) {
      return 'No tienes permisos para esta operacion';
    }
    if (error.status === 404) {
      return 'Endpoint no encontrado en el backend';
    }
    if (error.status >= 500) {
      return 'Error interno del servidor';
    }
    return 'No se pudo guardar el proyecto. Revisa los datos e intenta de nuevo.';
  }
}


