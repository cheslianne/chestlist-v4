import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../../apps/api/src/app';
import { loadServerConfig } from '../../apps/api/src/config';
import { InMemoryLifeStore } from '../../apps/api/src/services/lifeStore';

function setup() {
  const key = crypto.randomBytes(32).toString('hex');
  const store = new InMemoryLifeStore(key);
  const { app } = createApp({
    config: loadServerConfig({
      NODE_ENV: 'test',
      APP_URL: 'http://localhost:3000',
      DIARY_ENCRYPTION_KEY: key,
    }),
    lifeStore: store,
    enableRateLimits: false,
    verifyToken: async (token: string) => ({ id: token, email: 'user@example.com' }),
  });
  const as = (user: string) => ({ Authorization: `Bearer ${user}` });
  const addBlock = (extra: object = {}) =>
    request(app)
      .post('/api/v1/planner/time-blocks')
      .set(as('user-a'))
      .send({
        planDate: '2027-01-02',
        title: 'Cook Breakfast',
        category: 'Chores',
        priority: 'high',
        startMinute: 300,
        endMinute: 420,
        ...extra,
      });
  return { app, store, as, addBlock };
}

describe('Integration: time plan blocks and their tasks (ADR-083)', () => {
  it('lists a new block as a task only when asked', async () => {
    const { store, addBlock } = setup();
    expect((await addBlock()).body.data.timeBlock.taskId).toBeNull();
    expect(await store.listTasks('user-a')).toHaveLength(0);

    const res = await addBlock({ addToTasks: true });
    expect(res.status).toBe(201);
    const [task] = await store.listTasks('user-a');
    expect(res.body.data.timeBlock.taskId).toBe(task.id);
    expect(task).toMatchObject({
      title: 'Cook Breakfast',
      category: 'Chores',
      priority: 'high',
      scheduledDate: '2027-01-02',
      estimatedMinutes: 120,
    });
  });

  it('leaves no task behind when the block cannot be saved', async () => {
    const { store, addBlock } = setup();
    vi.spyOn(store, 'createTimeBlock').mockRejectedValueOnce(new Error('down'));
    expect((await addBlock({ addToTasks: true })).status).toBe(500);
    expect(await store.listTasks('user-a')).toHaveLength(0);
  });

  it('copies renames and done ticks both ways', async () => {
    const { app, store, as, addBlock } = setup();
    const { id, taskId } = (await addBlock({ addToTasks: true })).body.data.timeBlock;

    await request(app)
      .patch(`/api/v1/planner/time-blocks/${id}`)
      .set(as('user-a'))
      .send({ title: 'Cook lunch', isCompleted: true });
    expect((await store.listTasks('user-a'))[0]).toMatchObject({
      title: 'Cook lunch',
      status: 'done',
    });

    await request(app)
      .patch(`/api/v1/tasks/${taskId}`)
      .set(as('user-a'))
      .send({ title: 'Cook dinner', status: 'not_started' });
    expect(await store.getTimeBlock('user-a', id)).toMatchObject({
      title: 'Cook dinner',
      isCompleted: false,
    });
  });

  it('keeps the other side when one is deleted, and can list the block again', async () => {
    const { app, store, as, addBlock } = setup();
    const { id, taskId } = (await addBlock({ addToTasks: true })).body.data.timeBlock;
    await request(app).delete(`/api/v1/tasks/${taskId}`).set(as('user-a'));
    expect((await store.getTimeBlock('user-a', id))?.taskId).toBeNull();

    const url = `/api/v1/planner/time-blocks/${id}/task`;
    expect((await request(app).post(url).set(as('user-a'))).status).toBe(200);
    await request(app).post(url).set(as('user-a'));
    expect(await store.listTasks('user-a')).toHaveLength(1);

    await request(app).delete(`/api/v1/planner/time-blocks/${id}`).set(as('user-a'));
    expect(await store.listTasks('user-a')).toHaveLength(1);
  });

  it('never touches another account’s block', async () => {
    const { app, store, as, addBlock } = setup();
    const { id } = (await addBlock()).body.data.timeBlock;
    const res = await request(app).post(`/api/v1/planner/time-blocks/${id}/task`).set(as('user-b'));
    expect(res.status).toBe(404);
    expect(await store.listTasks('user-b')).toHaveLength(0);
  });
});
