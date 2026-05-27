import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { IonButtons, IonContent, IonHeader, IonMenuButton, IonTitle, IonToolbar } from '@ionic/angular/standalone';
import { ProjectFormComponent } from '../proyectform/project-form.component';

@Component({
  selector: 'app-anadir-proyectos',
  templateUrl: './anadir-proyectos.page.html',
  styleUrls: ['./anadir-proyectos.page.scss'],
  standalone: true,
  imports: [CommonModule, IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, ProjectFormComponent],
})
export class AnadirProyectosPage {}

