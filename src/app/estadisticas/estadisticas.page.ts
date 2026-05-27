import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonDatetime,
  IonDatetimeButton,
  IonHeader,
  IonIcon,
  IonLabel,
  IonMenuButton,
  IonModal,
  IonTitle,
  IonToolbar
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  calendarOutline,
  checkmarkCircleOutline,
  closeCircleOutline,
  documentTextOutline,
  mailUnreadOutline,
  peopleOutline,
  timeOutline
} from 'ionicons/icons';
import { firstValueFrom } from 'rxjs';
import { AccessMode, ProjectDto } from '../api/models';
import { AccessRequestsApiService } from '../api/access-requests-api.service';
import { AreasApiService } from '../api/areas-api.service';
import { ProjectsApiService } from '../api/projects-api.service';
import { UsersApiService } from '../api/users-api.service';

interface ChartPoint {
  label: string;
  value: number;
}

interface GrantedByYearPoint {
  label: string;
  granted: number;
  notGranted: number;
  total: number;
}

@Component({
  selector: 'app-estadisticas',
  templateUrl: './estadisticas.page.html',
  styleUrls: ['./estadisticas.page.scss'],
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
    IonCardHeader,
    IonCardTitle,
    IonCardSubtitle,
    IonCardContent,
    IonIcon,
    IonLabel,
    IonModal,
    IonDatetime,
    IonDatetimeButton
  ]
})
export class EstadisticasPage implements OnInit {
  private readonly monthLabels = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  readonly startMonthFilterMax = `${new Date().getFullYear() + 8}-12-31`;

  allProjects: ProjectDto[] = [];
  totalUsers = 0;
  totalAccessRequests = 0;
  acceptedRequestsCount = 0;
  pendingRequestsCount = 0;
  rejectedRequestsCount = 0;
  areaData: ChartPoint[] = [];
  areaGroupById = new Map<number, string>();

  yearData: ChartPoint[] = [];
  monthData: ChartPoint[] = [];
  budgetData: ChartPoint[] = [];
  grantedByYearData: GrantedByYearPoint[] = [];

  topProjectsByOwnerBudget: ProjectDto[] = [];
  topProjectsByTotalBudget: ProjectDto[] = [];
  selectedStartMonthFrom: string | null = null;
  selectedStartMonthTo: string | null = null;

  constructor(
    private readonly projectsApi: ProjectsApiService,
    private readonly areasApi: AreasApiService,
    private readonly usersApi: UsersApiService,
    private readonly accessRequestsApi: AccessRequestsApiService
  ) {
    addIcons({
      'document-text-outline': documentTextOutline,
      'people-outline': peopleOutline,
      'mail-unread-outline': mailUnreadOutline,
      'calendar-outline': calendarOutline,
      'checkmark-circle-outline': checkmarkCircleOutline,
      'time-outline': timeOutline,
      'close-circle-outline': closeCircleOutline
    });
  }

  get selectedStartMonthFromLabel(): string {
    if (!this.selectedStartMonthFrom) {
      return 'Todos los meses';
    }
    const parsed = new Date(this.selectedStartMonthFrom);
    if (!Number.isFinite(parsed.getTime())) {
      return 'Todos los meses';
    }
    return new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(parsed);
  }

  get selectedStartMonthToLabel(): string {
    if (!this.selectedStartMonthTo) {
      return 'Todos los meses';
    }
    const parsed = new Date(this.selectedStartMonthTo);
    if (!Number.isFinite(parsed.getTime())) {
      return 'Todos los meses';
    }
    return new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(parsed);
  }

  get projectsForStats(): ProjectDto[] {
    if (!this.selectedStartMonthFrom && !this.selectedStartMonthTo) {
      return this.allProjects;
    }
    const from = this.extractYearMonth(this.selectedStartMonthFrom);
    const to = this.extractYearMonth(this.selectedStartMonthTo);
    const fromIndex = from ? (from.year * 12 + from.month) : Number.NEGATIVE_INFINITY;
    const toIndex = to ? (to.year * 12 + to.month) : Number.POSITIVE_INFINITY;
    const minIndex = Math.min(fromIndex, toIndex);
    const maxIndex = Math.max(fromIndex, toIndex);

    return this.allProjects.filter((project) => {
      const projectStart = this.extractYearMonth(project.startDate ?? null);
      if (!projectStart) {
        return false;
      }
      const projectIndex = projectStart.year * 12 + projectStart.month;
      return projectIndex >= minIndex && projectIndex <= maxIndex;
    });
  }

  async ngOnInit(): Promise<void> {
    await Promise.all([
      this.loadSummaryMetrics(),
      this.loadProjectsAndAreas()
    ]);

    this.recomputeCharts();
  }

  onStartMonthFilterChange(): void {
    this.recomputeCharts();
  }

  clearStartMonthFrom(): void {
    this.selectedStartMonthFrom = null;
    this.recomputeCharts();
  }

  clearStartMonthTo(): void {
    this.selectedStartMonthTo = null;
    this.recomputeCharts();
  }

  private async loadSummaryMetrics(): Promise<void> {
    try {
      const users = await firstValueFrom(this.usersApi.getUsers());
      this.totalUsers = users.length;

      const userIds = users
        .map((user) => Number(user.id))
        .filter((id) => Number.isFinite(id));

      if (!userIds.length) {
        this.totalAccessRequests = 0;
        return;
      }

      const sentRequestsByUser = await Promise.all(
        userIds.map((userId) => firstValueFrom(this.accessRequestsApi.getSent(userId)))
      );

      const uniqueById = new Map<number, { status?: string }>();
      for (const list of sentRequestsByUser) {
        for (const request of list) {
          const requestId = Number(request.id);
          if (!Number.isFinite(requestId)) {
            continue;
          }
          if (!uniqueById.has(requestId)) {
            uniqueById.set(requestId, { status: request.status ?? '' });
          }
        }
      }

      const uniqueRequests = [...uniqueById.values()];
      this.totalAccessRequests = uniqueRequests.length;
      this.acceptedRequestsCount = uniqueRequests.filter((request) => String(request.status).toUpperCase() === 'APPROVED').length;
      this.pendingRequestsCount = uniqueRequests.filter((request) => String(request.status).toUpperCase() === 'PENDING').length;
      this.rejectedRequestsCount = uniqueRequests.filter((request) => String(request.status).toUpperCase() === 'REJECTED').length;
    } catch {
      this.totalUsers = 0;
      this.totalAccessRequests = 0;
      this.acceptedRequestsCount = 0;
      this.pendingRequestsCount = 0;
      this.rejectedRequestsCount = 0;
    }
  }

  private async loadProjectsAndAreas(): Promise<void> {
    try {
      this.allProjects = await firstValueFrom(this.projectsApi.getAll());
    } catch {
      this.allProjects = [];
    }

    await Promise.all(
      this.allProjects.map(async (project) => {
        if (!project.id || project.areas?.length || project.areaIds?.length) {
          return;
        }
        try {
          project.areas = await firstValueFrom(this.projectsApi.getAreas(project.id));
        } catch {
          project.areas = [];
        }
      })
    );

    try {
      const areas = await firstValueFrom(this.areasApi.getAreas());
      this.areaGroupById = new Map(
        areas.map((area) => [Number(area.id), String(area.groupName ?? '').trim()])
      );
    } catch {
      this.areaGroupById = new Map<number, string>();
    }
  }

  get maxYearValue(): number {
    return this.maxValue(this.yearData);
  }

  get maxBudgetValue(): number {
    return this.maxValue(this.budgetData);
  }

  get maxMonthValue(): number {
    return this.maxValue(this.monthData);
  }

  get maxAreaValue(): number {
    return this.maxValue(this.areaData);
  }

  get maxGrantedByYearTotal(): number {
    return this.grantedByYearData.length ? Math.max(...this.grantedByYearData.map((item) => item.total)) : 0;
  }

  get maxTopOwnerBudget(): number {
    return this.topProjectsByOwnerBudget.length
      ? Math.max(...this.topProjectsByOwnerBudget.map((project) => Number(project.budgetOwner ?? 0)))
      : 0;
  }

  get maxTopTotalBudget(): number {
    return this.topProjectsByTotalBudget.length
      ? Math.max(...this.topProjectsByTotalBudget.map((project) => Number(project.budgetTotal ?? 0)))
      : 0;
  }

  get monthlyPolylinePoints(): string {
    if (!this.monthData.length) {
      return '';
    }

    return this.monthData
      .map((point, index) => `${this.monthX(index)},${this.monthY(point.value)}`)
      .join(' ');
  }

  get accessPublicCount(): number {
    return this.projectsForStats.filter((project) => project.accessMode === AccessMode.PUBLIC).length;
  }

  get accessRequestCount(): number {
    return this.projectsForStats.length - this.accessPublicCount;
  }

  get accessPublicPercent(): number {
    if (!this.projectsForStats.length) {
      return 0;
    }
    return Math.round((this.accessPublicCount / this.projectsForStats.length) * 100);
  }

  get accessRequestPercent(): number {
    if (!this.projectsForStats.length) {
      return 0;
    }
    return 100 - this.accessPublicPercent;
  }

  get acceptedRequestsPercent(): number {
    if (!this.totalAccessRequests) {
      return 0;
    }
    return Number(((this.acceptedRequestsCount / this.totalAccessRequests) * 100).toFixed(1));
  }

  get pendingRequestsPercent(): number {
    if (!this.totalAccessRequests) {
      return 0;
    }
    return Number(((this.pendingRequestsCount / this.totalAccessRequests) * 100).toFixed(1));
  }

  get rejectedRequestsPercent(): number {
    if (!this.totalAccessRequests) {
      return 0;
    }
    return Number(((this.rejectedRequestsCount / this.totalAccessRequests) * 100).toFixed(1));
  }

  getAccessPieStyle(): Record<string, string> {
    const publicPercent = this.accessPublicPercent;
    return {
      background: `conic-gradient(#2563eb 0% ${publicPercent}%, #fb923c ${publicPercent}% 100%)`
    };
  }

  barWidth(value: number, max: number): string {
    if (!max) {
      return '0%';
    }

    return `${Math.max(6, Math.round((value / max) * 100))}%`;
  }

  yearBarHeight(value: number): string {
    if (value <= 0 || !this.maxYearValue) {
      return '0%';
    }

    return `${Math.max(6, Math.round((value / this.maxYearValue) * 100))}%`;
  }

  grantedYearBarHeight(value: number): string {
    if (value <= 0 || !this.maxGrantedByYearTotal) {
      return '0%';
    }

    return `${Math.max(8, Math.round((value / this.maxGrantedByYearTotal) * 100))}%`;
  }

  monthX(index: number): number {
    if (this.monthData.length <= 1) {
      return 4;
    }
    return 4 + (index * 92) / (this.monthData.length - 1);
  }

  monthY(value: number): number {
    const top = 8;
    const bottom = 88;
    if (!this.maxMonthValue) {
      return bottom;
    }
    return bottom - ((value / this.maxMonthValue) * (bottom - top));
  }

  rankClass(index: number, metric: 'owner' | 'total'): string {
    if (metric === 'owner') {
      return index === 0 ? 'rank-indigo' : 'rank-neutral';
    }

    return index === 0 ? 'rank-slate' : 'rank-neutral';
  }

  private groupByYear(): ChartPoint[] {
    const currentYear = new Date().getFullYear();
    const yearStart = currentYear - 8;
    const yearEnd = currentYear;
    const lowerBucketLabel = `<${yearStart}`;
    const upperBucketLabel = `>${yearEnd}`;

    const byLabel = new Map<string, number>();
    byLabel.set(lowerBucketLabel, 0);
    for (let year = yearStart; year <= yearEnd; year++) {
      byLabel.set(String(year), 0);
    }
    byLabel.set(upperBucketLabel, 0);

    for (const project of this.projectsForStats) {
      const year = Number(project.requestYear);
      if (!Number.isFinite(year)) {
        continue;
      }

      if (year < yearStart) {
        byLabel.set(lowerBucketLabel, (byLabel.get(lowerBucketLabel) ?? 0) + 1);
        continue;
      }

      if (year > yearEnd) {
        byLabel.set(upperBucketLabel, (byLabel.get(upperBucketLabel) ?? 0) + 1);
        continue;
      }

      const yearLabel = String(year);
      byLabel.set(yearLabel, (byLabel.get(yearLabel) ?? 0) + 1);
    }

    return [
      { label: lowerBucketLabel, value: byLabel.get(lowerBucketLabel) ?? 0 },
      ...Array.from({ length: yearEnd - yearStart + 1 }, (_, index) => {
        const yearLabel = String(yearStart + index);
        return { label: yearLabel, value: byLabel.get(yearLabel) ?? 0 };
      }),
      { label: upperBucketLabel, value: byLabel.get(upperBucketLabel) ?? 0 }
    ];
  }

  topProgressWidth(value: number, max: number): string {
    if (!max || value <= 0) {
      return '3%';
    }
    return `${Math.max(3, Math.round((value / max) * 100))}%`;
  }

  private groupByMonth(): ChartPoint[] {
    const counts = new Array<number>(12).fill(0);

    for (const project of this.projectsForStats) {
      const projectStart = this.extractYearMonth(project.startDate ?? null);
      if (!projectStart) {
        continue;
      }
      counts[projectStart.month - 1] += 1;
    }

    return this.monthLabels.map((label, index) => ({
      label,
      value: counts[index]
    }));
  }

  private groupBudgetByScope(): ChartPoint[] {
    const summary = this.projectsForStats.reduce((acc, project) => {
      const key = project.isConsortium ? 'Consorcio' : 'Individual';
      const value = project.isConsortium ? (project.budgetTotal ?? 0) : (project.budgetOwner ?? 0);
      acc[key] = (acc[key] ?? 0) + value;
      return acc;
    }, {} as Record<string, number>);

    return Object.entries(summary).map(([label, budget]) => ({
      label,
      value: Math.round(budget / 1000)
    }));
  }

  private groupGrantedByYear(): GrantedByYearPoint[] {
    const currentYear = new Date().getFullYear();
    const yearStart = currentYear - 8;
    const yearEnd = currentYear;
    const lowerBucketLabel = `<${yearStart}`;
    const upperBucketLabel = `>${yearEnd}`;

    const byLabel = new Map<string, { granted: number; notGranted: number }>();
    byLabel.set(lowerBucketLabel, { granted: 0, notGranted: 0 });
    for (let year = yearStart; year <= yearEnd; year++) {
      byLabel.set(String(year), { granted: 0, notGranted: 0 });
    }
    byLabel.set(upperBucketLabel, { granted: 0, notGranted: 0 });

    for (const project of this.projectsForStats) {
      const year = Number(project.requestYear);
      if (!Number.isFinite(year)) {
        continue;
      }

      const label = year < yearStart
        ? lowerBucketLabel
        : year > yearEnd
          ? upperBucketLabel
          : String(year);

      const bucket = byLabel.get(label);
      if (!bucket) {
        continue;
      }

      if (project.isGranted) {
        bucket.granted += 1;
      } else {
        bucket.notGranted += 1;
      }
    }

    return [
      {
        label: lowerBucketLabel,
        granted: byLabel.get(lowerBucketLabel)?.granted ?? 0,
        notGranted: byLabel.get(lowerBucketLabel)?.notGranted ?? 0,
        total: (byLabel.get(lowerBucketLabel)?.granted ?? 0) + (byLabel.get(lowerBucketLabel)?.notGranted ?? 0)
      },
      ...Array.from({ length: yearEnd - yearStart + 1 }, (_, index) => {
        const label = String(yearStart + index);
        const granted = byLabel.get(label)?.granted ?? 0;
        const notGranted = byLabel.get(label)?.notGranted ?? 0;
        return {
          label,
          granted,
          notGranted,
          total: granted + notGranted
        };
      }),
      {
        label: upperBucketLabel,
        granted: byLabel.get(upperBucketLabel)?.granted ?? 0,
        notGranted: byLabel.get(upperBucketLabel)?.notGranted ?? 0,
        total: (byLabel.get(upperBucketLabel)?.granted ?? 0) + (byLabel.get(upperBucketLabel)?.notGranted ?? 0)
      }
    ];
  }

  private groupByAreaGroup(): ChartPoint[] {
    const counts = new Map<string, number>();

    for (const project of this.projectsForStats) {
      const groupsInProject = new Set<string>();

      for (const area of project.areas ?? []) {
        const groupName = String(area.groupName ?? '').trim();
        if (groupName) {
          groupsInProject.add(groupName);
        }
      }

      for (const areaId of project.areaIds ?? []) {
        const groupName = String(this.areaGroupById.get(Number(areaId)) ?? '').trim();
        if (groupName) {
          groupsInProject.add(groupName);
        }
      }

      groupsInProject.forEach((groupName) => {
        counts.set(groupName, (counts.get(groupName) ?? 0) + 1);
      });
    }

    return [...counts.entries()]
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
      .slice(0, 6);
  }

  private recomputeCharts(): void {
    this.yearData = this.groupByYear();
    this.monthData = this.groupByMonth();
    this.budgetData = this.groupBudgetByScope();
    this.areaData = this.groupByAreaGroup();
    this.grantedByYearData = this.groupGrantedByYear();

    this.topProjectsByOwnerBudget = [...this.projectsForStats]
      .sort((a, b) => (b.budgetOwner ?? 0) - (a.budgetOwner ?? 0))
      .slice(0, 5);

    this.topProjectsByTotalBudget = [...this.projectsForStats]
      .sort((a, b) => (b.budgetTotal ?? 0) - (a.budgetTotal ?? 0))
      .slice(0, 5);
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

  private maxValue(data: ChartPoint[]): number {
    return data.length ? Math.max(...data.map((d) => d.value)) : 0;
  }
}

