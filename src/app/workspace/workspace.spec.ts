import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { IDBFactory } from 'fake-indexeddb';
import { routes } from '../app.routes';
import { DocumentContent } from './document';

it('shares edits across routes and restores nested rows on reset', async () => {
  const content: DocumentContent = {
    metadata: { title: 'Release plan', team: { owner: 'Team' } },
    brief: { summary: 'Launch', body: 'Notes', audience: { primary: '' } },
    delivery: {
      milestones: [
        { id: 'launch', label: 'Launch', tasks: [{ id: 'review', label: 'Review', done: false }] },
      ],
    },
  };
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('fetch', async () => Response.json({ revision: 1, content }));
  try {
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
    const base = '/documents/release-plan/';
    const harness = await RouterTestingHarness.create(base + 'brief');
    const page = harness.routeNativeElement!;
    await vi.waitFor(() => expect(page.querySelector('#owner')).toBeTruthy());
    const owner = page.querySelector<HTMLInputElement>('#owner')!;
    owner.value = 'Studio';
    owner.dispatchEvent(new Event('input'));
    await harness.navigateByUrl(base + 'delivery');
    expect(page.querySelector<HTMLInputElement>('#owner')?.value).toBe('Studio');
    page.querySelector<HTMLButtonElement>('#add-task-launch')!.click();
    harness.detectChanges();
    await harness.navigateByUrl(base + 'brief');
    expect(page.querySelector<HTMLButtonElement>('.save')?.disabled).toBe(true);
    expect(page.textContent).toContain('Review milestones and tasks');
    await harness.navigateByUrl(base + 'delivery');
    page.querySelector<HTMLButtonElement>('[aria-label="Remove milestone 1"]')!.click();
    harness.detectChanges();
    expect(page.textContent).toContain('No milestones yet');
    page.querySelector<HTMLButtonElement>('.reset')!.click();
    await vi.waitFor(() =>
      expect(page.querySelector<HTMLInputElement>('#task-launch-review')?.value).toBe('Review'),
    );
    expect(page.querySelector<HTMLInputElement>('#owner')?.value).toBe('Team');
  } finally {
    vi.unstubAllGlobals();
  }
});
