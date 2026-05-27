import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  IonButtons,
  IonContent,
  IonHeader,
  IonMenuButton,
  IonTitle,
  IonToolbar
} from '@ionic/angular/standalone';
import { firstValueFrom } from 'rxjs';
import { Area, ProjectDto, ProjectInstitutionViewDto } from '../api/models';
import { ProjectsApiService } from '../api/projects-api.service';
import { ProjectFormComponent } from '../proyectform/project-form.component';

@Component({
  selector: 'app-editar-proyecto',
  templateUrl: './editar-proyecto.page.html',
  styleUrls: ['./editar-proyecto.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonMenuButton,
    IonTitle,
    IonContent,
    ProjectFormComponent
  ]
})
export class EditarProyectoPage implements OnInit {
  project: ProjectDto | null = null;
  loading = false;
  errorMessage = '';

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly projectsApi: ProjectsApiService
  ) {}

  async ngOnInit(): Promise<void> {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isFinite(id) || id <= 0) {
      this.errorMessage = 'Proyecto invalido.';
      return;
    }
    await this.loadProject(id);
  }

  private async loadProject(projectId: number): Promise<void> {
    this.loading = true;
    this.errorMessage = '';
    try {
      const project = await firstValueFrom(this.projectsApi.getById(projectId));
      this.project = await this.hydrateProjectRelations(projectId, project);
    } catch {
      this.errorMessage = 'No se pudo cargar el proyecto para editar.';
    } finally {
      this.loading = false;
    }
  }

  private async hydrateProjectRelations(projectId: number, project: ProjectDto): Promise<ProjectDto> {
    const hydratedProject: ProjectDto = { ...project };
    const tasks: Array<Promise<void>> = [];

    if (!project.areas?.length && !project.areaIds?.length) {
      tasks.push(
        firstValueFrom(this.projectsApi.getAreas(projectId))
          .then((areas: Area[]) => {
            hydratedProject.areas = areas;
            hydratedProject.areaIds = areas.map((area) => area.id);
          })
          .catch(() => {
           
          })
      );
    }

    if (!project.institutions?.length) {
      tasks.push(
        firstValueFrom(this.projectsApi.getInstitutions(projectId))
          .then((institutions: ProjectInstitutionViewDto[]) => {
            hydratedProject.institutions = institutions;
          })
          .catch(() => {
          })
      );
    }

    if (!tasks.length) {
      return hydratedProject;
    }

    await Promise.all(tasks);
    return hydratedProject;
  }

  goBack(): void {
    void this.router.navigate(['/app/mis-proyectos']);
  }
}


