import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AlertController } from '@ionic/angular';
import { catchError, finalize, firstValueFrom, map, of, Subject, Subscription, switchMap } from 'rxjs';
import {
  IonBadge,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonIcon,
  IonLabel,
  IonMenuButton,
  IonSegment,
  IonSegmentButton,
  IonText,
  IonTitle,
  IonToolbar
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  checkmarkOutline,
  closeOutline,
  mailOutline,
  timeOutline
} from 'ionicons/icons';
import { AccessRequestsApiService } from '../api/access-requests-api.service';
import { AuthApiService } from '../api/auth-api.service';
import { AccessRequest, AccessRequestStatus } from '../api/models';
import { ProjectsApiService } from '../api/projects-api.service';

type RequestSegment = 'received-pending' | 'received-approved' | 'received-rejected' | 'sent';

interface AccessRequestVm extends AccessRequest {
  id: number;
  status: AccessRequestStatus;
  createdAt: string;
  resolvedAt: string | null;
  decisionComment: string | null;
  projectTitle: string;
  canResolve: boolean;
}

@Component({
  selector: 'app-solicitudes',
  templateUrl: './solicitudes.page.html',
  styleUrls: ['./solicitudes.page.scss'],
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
    IonSegment,
    IonSegmentButton,
    IonLabel,
    IonBadge,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardContent,
    IonButton,
    IonIcon,
    IonText
  ]
})
export class SolicitudesPage implements OnDestroy {
  segment: RequestSegment = 'received-pending';
  isLoggedIn = false;
  loading = false;
  errorMessage = '';
  successMessage = '';

  private currentUserId: number | null = null;
  private readonly segmentChanges$ = new Subject<RequestSegment>();
  private segmentLoadSub: Subscription;
  private projectTitleById = new Map<number, string>();

  receivedPending: AccessRequestVm[] = [];
  receivedApproved: AccessRequestVm[] = [];
  receivedRejected: AccessRequestVm[] = [];
  sentRequests: AccessRequestVm[] = [];

  constructor(
    private readonly authApi: AuthApiService,
    private readonly projectsApi: ProjectsApiService,
    private readonly accessRequestsApi: AccessRequestsApiService,
    private readonly alertController: AlertController
  ) {
    addIcons({
      'time-outline': timeOutline,
      'checkmark-outline': checkmarkOutline,
      'close-outline': closeOutline,
      'mail-outline': mailOutline
    });

    this.segmentLoadSub = this.segmentChanges$
      .pipe(
        switchMap((segment) => {
          if (!this.currentUserId || this.currentUserId <= 0) {
            return of({ segment, list: [] as AccessRequest[] });
          }

          this.loading = true;
          this.errorMessage = '';

          return this.fetchRequestsForSegment(segment)
            .pipe(
              map((list) => ({ segment, list })),
              catchError((error: unknown) => {
                this.errorMessage = this.mapHttpErrorToMessage(error);
                return of({ segment, list: [] as AccessRequest[] });
              }),
              finalize(() => {
                this.loading = false;
              })
            );
        })
      )
      .subscribe(({ segment, list }) => {
        this.applySegmentData(segment, list);
      });
  }

  async ionViewWillEnter(): Promise<void> {
    await this.loadRequestsContext();
    this.reloadActiveSegment();
  }

  ngOnDestroy(): void {
    this.segmentLoadSub.unsubscribe();
  }

  onSegmentChange(): void {
    this.reloadActiveSegment();
  }

  formatDate(iso: string | null | undefined): string {
    if (!iso) {
      return '-';
    }
    return new Intl.DateTimeFormat('es-ES', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(new Date(iso));
  }

  badgeColor(status: AccessRequestStatus): 'success' | 'danger' | 'medium' {
    if (status === 'APPROVED') {
      return 'success';
    }
    if (status === 'REJECTED') {
      return 'danger';
    }
    return 'medium';
  }

  badgeText(status: AccessRequestStatus): string {
    if (status === 'APPROVED') {
      return 'Aprobada';
    }
    if (status === 'REJECTED') {
      return 'Rechazada';
    }
    return 'Pendiente';
  }

  badgeIcon(status: AccessRequestStatus): string {
    if (status === 'APPROVED') {
      return 'checkmark-outline';
    }
    if (status === 'REJECTED') {
      return 'close-outline';
    }
    return 'time-outline';
  }

  async approve(request: AccessRequestVm): Promise<void> {
    await this.resolveRequest(request, 'APPROVED');
  }

  async reject(request: AccessRequestVm): Promise<void> {
    await this.resolveRequest(request, 'REJECTED');
  }

  private async resolveRequest(request: AccessRequestVm, decision: 'APPROVED' | 'REJECTED'): Promise<void> {
    if (!this.currentUserId) {
      return;
    }

    const alert = await this.alertController.create({
      header: decision === 'APPROVED' ? 'Aprobar solicitud' : 'Rechazar solicitud',
      message: 'Puedes añadir un comentario opcional para la resolución.',
      inputs: [
        {
          name: 'comment',
          type: 'textarea',
          placeholder: 'Comentario (opcional)'
        }
      ],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: decision === 'APPROVED' ? 'Aprobar' : 'Rechazar',
          handler: (data: { comment?: string }) => {
            void this.submitDecision(request.id, decision, data.comment ?? '');
          }
        }
      ]
    });

    await alert.present();
  }

  private async submitDecision(id: number, decision: 'APPROVED' | 'REJECTED', comment: string): Promise<void> {
    if (!this.currentUserId) {
      return;
    }

    this.loading = true;
    this.errorMessage = '';
    this.successMessage = '';

    try {
      const payload: AccessRequest = {
        id,
        projectId: 0,
        requesterUserId: 0,
        reason: '',
        resolvedByUserId: this.currentUserId,
        decisionComment: comment
      };
      const request$ = decision === 'APPROVED'
        ? this.accessRequestsApi.approve(payload)
        : this.accessRequestsApi.reject(payload);
      await firstValueFrom(request$);
      this.successMessage = decision === 'APPROVED'
        ? 'Solicitud aprobada correctamente.'
        : 'Solicitud rechazada correctamente.';
      this.reloadActiveSegment();
    } catch (error: unknown) {
      this.errorMessage = this.mapHttpErrorToMessage(error);
    } finally {
      this.loading = false;
    }
  }

  private async loadRequestsContext(): Promise<void> {
    const currentUser = this.authApi.currentUser();
    this.isLoggedIn = !!currentUser;
    this.currentUserId = currentUser ? Number(currentUser.id) : null;
    this.errorMessage = '';
    this.successMessage = '';

    if (!this.isLoggedIn || !this.currentUserId || this.currentUserId <= 0 || Number.isNaN(this.currentUserId)) {
      this.clearLists();
      return;
    }

    const projects = await firstValueFrom(this.projectsApi.getAll()).catch(() => []);
    this.projectTitleById = new Map<number, string>(
      projects
        .filter((project) => !!project.id)
        .map((project) => [Number(project.id), project.title])
    );
  }

  private fetchRequestsForSegment(segment: RequestSegment) {
    if (!this.currentUserId || this.currentUserId <= 0) {
      return of([] as AccessRequest[]);
    }

    if (segment === 'received-pending') {
      return this.accessRequestsApi.getReceived('PENDING', this.currentUserId);
    }

    if (segment === 'received-approved') {
      return this.accessRequestsApi.getReceived('APPROVED', this.currentUserId);
    }

    if (segment === 'received-rejected') {
      return this.accessRequestsApi.getReceived('REJECTED', this.currentUserId);
    }

    return this.accessRequestsApi.getSent(this.currentUserId);
  }

  private applySegmentData(segment: RequestSegment, list: AccessRequest[]): void {
    if (segment === 'received-pending') {
      this.receivedPending = this.toVmList(list);
      return;
    }

    if (segment === 'received-approved') {
      this.receivedApproved = this.toVmList(list);
      return;
    }

    if (segment === 'received-rejected') {
      this.receivedRejected = this.toVmList(list);
      return;
    }

    this.sentRequests = this.toVmList(list);
  }

  private reloadActiveSegment(): void {
    if (!this.currentUserId || this.currentUserId <= 0) {
      return;
    }
    this.segmentChanges$.next(this.segment);
  }

  private toVmList(list: AccessRequest[]): AccessRequestVm[] {
    return list
      .map((item) => this.toVm(item))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  private toVm(item: AccessRequest): AccessRequestVm {
    const projectId = Number(item.projectId);
    const requesterUserId = Number(item.requesterUserId);

    return {
      ...item,
      id: Number(item.id),
      projectId,
      projectTitle: this.projectTitleById.get(projectId) || `Proyecto #${projectId}`,
      requesterUserId,
      reason: String(item.reason ?? '').trim() || 'Sin motivo especificado.',
      status: item.status ?? 'PENDING',
      createdAt: item.createdAt ?? new Date().toISOString(),
      resolvedAt: item.resolvedAt ?? null,
      decisionComment: item.decisionComment ?? null,
      canResolve: Boolean(item.canResolve)
    };
  }

  private clearLists(): void {
    this.receivedPending = [];
    this.receivedApproved = [];
    this.receivedRejected = [];
    this.sentRequests = [];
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
}








