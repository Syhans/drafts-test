export interface Task {
  id: string;
  label: string;
  done: boolean;
}

export interface Milestone {
  id: string;
  label: string;
  tasks: Task[];
}

export interface DocumentContent {
  metadata: { title: string; team: { owner: string } };
  brief: { summary: string; body: string; audience: { primary: string } };
  delivery: { milestones: Milestone[] };
}

export interface RemoteDocument {
  revision: number;
  content: DocumentContent;
}

export const limits = {
  title: 100,
  owner: 80,
  summary: 240,
  body: 5000,
  audience: 120,
  label: 120,
  milestones: 20,
  tasks: 30,
} as const;

export const files = [
  { id: 'creative-brief', type: 'Project brief' },
  { id: 'field-notes', type: 'Research notes' },
  { id: 'release-plan', type: 'Planning document' },
] as const;
