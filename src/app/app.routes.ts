import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'registro',
    pathMatch: 'full',
  },
  {
    path: 'registro',
    loadComponent: () => import('./registro/registro.page').then((m) => m.RegistroPage),
  },
  {
    path: 'login',
    loadComponent: () => import('./login/login.page').then((m) => m.LoginPage),
  },
  {
    path: 'verify-email',
    loadComponent: () => import('./verify-email/verify-email.page').then((m) => m.VerifyEmailPage),
  },
  {
    path: 'reset-password',
    loadComponent: () => import('./reset-password/reset-password.page').then((m) => m.ResetPasswordPage),
  },
  {
    path: 'confirm-password-change',
    loadComponent: () => import('./confirm-password-change/confirm-password-change.page').then((m) => m.ConfirmPasswordChangePage),
  },
  {
    path: 'app',
    children: [
      {
        path: 'dashboard',
        loadComponent: () => import('./dashboard/dashboard.page').then((m) => m.DashboardPage),
      },
      {
        path: 'mis-proyectos',
        loadComponent: () => import('./mis-proyectos/mis-proyectos.page').then((m) => m.MisProyectosPage),
      },
      {
        path: 'proyectos-usuario',
        loadComponent: () => import('./mis-proyectos/mis-proyectos.page').then((m) => m.MisProyectosPage),
      },
      {
        path: 'anadir-proyectos',
        loadComponent: () => import('./anadir-proyectos/anadir-proyectos.page').then((m) => m.AnadirProyectosPage),
      },
      {
        path: 'editar-proyecto/:id',
        loadComponent: () => import('./editar-proyecto/editar-proyecto.page').then((m) => m.EditarProyectoPage),
      },
      {
        path: 'buscar-proyecto',
        loadComponent: () => import('./buscar-proyecto/buscar-proyecto.page').then((m) => m.BuscarProyectoPage),
      },
      {
        path: 'gestio-usuarios',
        loadComponent: () => import('./gestio-usuarios/gestio-usuarios.page').then((m) => m.GestioUsuariosPage),
      },
      {
        path: 'solicitudes',
        loadComponent: () => import('./solicitudes/solicitudes.page').then((m) => m.SolicitudesPage),
      },
      {
        path: 'miperfil',
        loadComponent: () => import('./miperfil/miperfil.page').then((m) => m.MiperfilPage),
      },
      {
        path: 'estadisticas',
        loadComponent: () => import('./estadisticas/estadisticas.page').then((m) => m.EstadisticasPage),
      },
      {
        path: '',
        redirectTo: '/app/dashboard',
        pathMatch: 'full',
      },
    ],
  },
];

