import { TestBed } from '@angular/core/testing';
import { IDBFactory } from 'fake-indexeddb';
import { documentStore } from './document.store';

describe('document drafts', () => {
  const baseline = {
    revision: 1,
    content: {
      metadata: { title: 'Brief', team: { owner: 'Team' } },
      brief: { summary: 'Plan', body: 'Details', audience: { primary: '' } },
      delivery: { milestones: [] },
    },
  };
  const request = vi.fn<typeof fetch>();

  async function open(id = 'brief') {
    const store = TestBed.inject(documentStore(id));
    await vi.waitFor(() => expect(store.ready()).toBe(true));
    return store;
  }

  beforeEach(() => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    request.mockReset().mockImplementation(async () => Response.json(baseline));
    vi.stubGlobal('fetch', request);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('restores invalid edits from IndexedDB without submitting or affecting another document', async () => {
    const first = await open();
    first.fields.metadata.title().value.set('');
    TestBed.tick();
    await vi.waitFor(() => expect(first.writing()).toBe(false));
    await first.submit();
    const restored = await open();
    expect(restored.content().metadata.title).toBe('');
    expect(restored.invalid()).toBe(true);
    expect(request).toHaveBeenCalledTimes(1);
    expect((await open('notes')).content()).toEqual(baseline.content);
  });

  it('persists nested task changes and validates every row before saving', async () => {
    const store = await open();
    store.fields.delivery
      .milestones()
      .value.set([
        { id: 'launch', label: 'Launch', tasks: [{ id: 'announce', label: '', done: false }] },
      ]);
    TestBed.tick();
    await vi.waitFor(() => expect(store.pendingStorage()).toBe(false));
    const restored = await open();
    expect(restored.dirty()).toBe(true);
    await restored.submit();
    expect(request).toHaveBeenCalledTimes(1);
    const task = restored.fields.delivery.milestones[0].tasks[0];
    task.label().value.set('Announce launch');
    task.done().value.set(true);
    const content = restored.content();
    request.mockResolvedValueOnce(Response.json({ revision: 2, content }));
    await restored.submit();
    expect(JSON.parse(String(request.mock.calls.at(-1)?.[1]?.body)).content).toEqual({
      ...baseline.content,
      delivery: {
        milestones: [
          {
            id: 'launch',
            label: 'Launch',
            tasks: [{ id: 'announce', label: 'Announce launch', done: true }],
          },
        ],
      },
    });
  });

  it('retains a conflicting draft until reset retrieves the latest revision', async () => {
    const store = await open();
    store.fields.metadata.title().value.set('Local');
    request.mockResolvedValueOnce(new Response(null, { status: 409 }));
    await store.submit();
    expect(store.content().metadata.title).toBe('Local');
    expect(store.error()).toContain('newer revision');
    const remote = {
      revision: 2,
      content: { ...baseline.content, metadata: { ...baseline.content.metadata, title: 'Latest' } },
    };
    request.mockResolvedValueOnce(Response.json(remote));
    await store.clear();
    expect(store.content()).toEqual(remote.content);
    expect(store.dirty()).toBe(false);
    expect((await open()).content()).toEqual(baseline.content);
  });

  it('submits the whole file with its base revision and removes the persisted draft', async () => {
    const store = await open();
    store.fields.metadata.team.owner().value.set('Studio');
    const content = store.content();
    await store.persist();
    request.mockResolvedValueOnce(Response.json({ revision: 2, content }));
    await store.submit();
    expect(JSON.parse(String(request.mock.calls.at(-1)?.[1]?.body))).toEqual({
      revision: 1,
      content,
    });
    expect(store.baseline()?.revision).toBe(2);
    expect(store.dirty()).toBe(false);
    expect((await open()).content()).toEqual(baseline.content);
  });
});
