import { Routes } from '@angular/router';
import { files } from './workspace/document';

export const routes: Routes = [
  {
    path: 'documents/:id',
    canMatch: [(_route, segments) => files.some((file) => file.id === segments[1]?.path)],
    loadComponent: () => import('./workspace/workspace').then((m) => m.Workspace),
    children: [
      {
        path: 'brief',
        loadComponent: () => import('./workspace/brief').then((m) => m.BriefEditor),
      },
      {
        path: 'delivery',
        loadComponent: () => import('./workspace/delivery').then((m) => m.DeliveryEditor),
      },
      { path: 'json', loadComponent: () => import('./workspace/preview').then((m) => m.Preview) },
      { path: '**', redirectTo: 'brief' },
    ],
  },
  { path: '**', redirectTo: 'documents/release-plan/brief' },
];
