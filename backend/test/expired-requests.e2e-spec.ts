import { TestApp } from './harness.js';

const REQUESTER = 1;
const SUPERVISOR = 3;
const MANAGER = 5;

/**
 * Requests are submitted on 2026-01-15 and asked for 2026-02-01; moving the
 * clock to 2026-02-02 expires them. Equipment 10 is B (standard), 20 is A.
 */
async function startWithData(): Promise<TestApp> {
  const t = await TestApp.start({ today: '2026-01-15' });
  await t.insertUsers(
    { id: REQUESTER, role: 'requester' },
    { id: SUPERVISOR, role: 'supervisor' },
    { id: MANAGER, role: 'department_manager' },
  );
  await t.insertEquipment(
    { id: 10, criticality: 'B', nextDueDate: '2026-01-20' },
    { id: 20, criticality: 'A', nextDueDate: '2026-01-20' },
  );
  return t;
}

describe('Expired requests', () => {
  let t: TestApp;

  beforeEach(async () => {
    t = await startWithData();
  });

  afterEach(async () => {
    await t.close();
  });

  async function submit(
    equipmentId: number,
    requestedDueDate: string,
  ): Promise<number> {
    const res = await t
      .as(REQUESTER)
      .post('/deferral-requests')
      .send({ equipmentId, requestedDueDate, reason: 'Spare parts late' })
      .expect(201);
    return res.body.id as number;
  }

  const approve = (userId: number, id: number) =>
    t.as(userId).post(`/deferral-requests/${id}/approve`);
  const reject = (userId: number, id: number, decisionNote: unknown = 'No') =>
    t.as(userId).post(`/deferral-requests/${id}/reject`).send({ decisionNote });
  const close = (userId: number | null, id: number | string) =>
    t.as(userId).post(`/deferral-requests/${id}/close`);

  async function rowOf(id: number) {
    const [row] = await t.query(
      `SELECT status, decided_by, decided_at IS NOT NULL AS has_decided_at, decision_note
         FROM deferral_request WHERE id = $1`,
      [id],
    );
    return row;
  }

  async function dueDateOf(equipmentId: number): Promise<string> {
    const [row] = await t.query<{ next_due_date: string }>(
      `SELECT next_due_date::text FROM equipment WHERE id = $1`,
      [equipmentId],
    );
    return row.next_due_date;
  }

  describe('pending list', () => {
    async function isExpiredOf(id: number): Promise<boolean> {
      const res = await t
        .as(SUPERVISOR)
        .get('/deferral-requests?status=pending')
        .expect(200);
      const row = (res.body.items as { id: number; isExpired: boolean }[]).find(
        (r) => r.id === id,
      );
      if (!row) throw new Error(`Request ${id} is not pending`);
      return row.isExpired;
    }

    it('marks a request expired once its requested date is before today', async () => {
      const id = await submit(10, '2026-02-01');
      expect(await isExpiredOf(id)).toBe(false);

      t.clock.set('2026-02-02');

      expect(await isExpiredOf(id)).toBe(true);
    });

    it('does not mark a request expired on its requested date', async () => {
      const id = await submit(10, '2026-02-01');
      t.clock.set('2026-02-01');

      expect(await isExpiredOf(id)).toBe(false);
    });
  });

  describe('deciding', () => {
    it('refuses approving an expired request with 422 and keeps the due date', async () => {
      const id = await submit(10, '2026-02-01');
      t.clock.set('2026-02-02');

      const res = await approve(SUPERVISOR, id).expect(422);

      expect(res.body.message).toMatch(/expired/i);
      expect(await rowOf(id)).toMatchObject({ status: 'pending' });
      expect(await dueDateOf(10)).toBe('2026-01-20');
    });

    it('refuses rejecting an expired request with 422', async () => {
      const id = await submit(10, '2026-02-01');
      t.clock.set('2026-02-02');

      const res = await reject(SUPERVISOR, id).expect(422);

      expect(res.body.message).toMatch(/expired/i);
      expect(await rowOf(id)).toMatchObject({ status: 'pending' });
    });

    it('still approves on the requested date itself', async () => {
      const id = await submit(10, '2026-02-01');
      t.clock.set('2026-02-01');

      await approve(SUPERVISOR, id).expect(200);
    });

    it('refuses an expired request with 422 before checking the permission', async () => {
      const id = await submit(10, '2026-02-01');
      t.clock.set('2026-02-02');

      await approve(MANAGER, id).expect(422);
    });
  });

  describe('POST /deferral-requests/:id/close', () => {
    it('closes an expired request as expired and records who closed it', async () => {
      const id = await submit(10, '2026-02-01');
      t.clock.set('2026-02-02');

      const res = await close(SUPERVISOR, id).expect(200);

      expect(res.body).toMatchObject({
        id,
        status: 'expired',
        decidedById: SUPERVISOR,
        decidedAt: expect.any(String),
        decisionNote: null,
      });
      expect(await rowOf(id)).toEqual({
        status: 'expired',
        decided_by: SUPERVISOR,
        has_decided_at: true,
        decision_note: null,
      });
      expect(await dueDateOf(10)).toBe('2026-01-20');
    });

    it('takes the closed request off the pending list', async () => {
      const id = await submit(10, '2026-02-01');
      t.clock.set('2026-02-02');
      await close(SUPERVISOR, id).expect(200);

      const res = await t
        .as(SUPERVISOR)
        .get('/deferral-requests?status=pending')
        .expect(200);

      expect(res.body.items).toEqual([]);
    });

    it('refuses closing a request that has not expired with 422', async () => {
      const id = await submit(10, '2026-02-01');
      t.clock.set('2026-02-01');

      const res = await close(SUPERVISOR, id).expect(422);

      expect(res.body.message).toMatch(/not expired/i);
      expect(await rowOf(id)).toMatchObject({ status: 'pending' });
    });

    it('refuses closing a decided request with 422', async () => {
      const id = await submit(10, '2026-02-01');
      await approve(SUPERVISOR, id).expect(200);
      t.clock.set('2026-02-02');

      const res = await close(SUPERVISOR, id).expect(422);

      expect(res.body.message).toMatch(/already approved/i);
    });

    it('refuses closing an already-closed request with 422', async () => {
      const id = await submit(10, '2026-02-01');
      t.clock.set('2026-02-02');
      await close(SUPERVISOR, id).expect(200);

      await close(SUPERVISOR, id).expect(422);
    });

    it.each([
      ['requester', REQUESTER],
      ['department manager', MANAGER],
    ])(
      'refuses a %s closing a standard request with 403',
      async (_, userId) => {
        const id = await submit(10, '2026-02-01');
        t.clock.set('2026-02-02');

        await close(userId, id).expect(403);

        expect(await rowOf(id)).toMatchObject({ status: 'pending' });
      },
    );

    it('needs a department manager to close an expired over-limit request', async () => {
      const id = await submit(20, '2026-02-25'); // 36 days past the original due date
      t.clock.set('2026-02-26');

      await close(SUPERVISOR, id).expect(403);
      await close(MANAGER, id).expect(200);
    });

    it('refuses an unknown request with 404', async () => {
      await close(SUPERVISOR, 999).expect(404);
    });

    it('refuses a malformed id with 400', async () => {
      await close(SUPERVISOR, 'abc').expect(400);
    });

    it('refuses a request without X-User-Id with 401', async () => {
      await close(null, 1).expect(401);
    });

    it('lets exactly one of two simultaneous closes succeed', async () => {
      const id = await submit(10, '2026-02-01');
      t.clock.set('2026-02-02');

      const results = await Promise.all([
        close(SUPERVISOR, id),
        close(SUPERVISOR, id),
      ]);

      expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
        200, 422,
      ]);
    });
  });

  describe('submitting over an expired request', () => {
    it('closes the expired request with no decider, then creates the new one', async () => {
      const expired = await submit(10, '2026-02-01');
      t.clock.set('2026-02-02');

      const res = await t
        .as(REQUESTER)
        .post('/deferral-requests')
        .send({
          equipmentId: 10,
          requestedDueDate: '2026-02-10',
          reason: 'Still waiting for parts',
        })
        .expect(201);

      expect(await rowOf(expired)).toEqual({
        status: 'expired',
        decided_by: null,
        has_decided_at: true,
        decision_note: null,
      });
      expect(await rowOf(res.body.id as number)).toMatchObject({
        status: 'pending',
      });
      const [cycles] = await t.query<{ count: number }>(
        `SELECT COUNT(DISTINCT cycle_id)::int AS count FROM deferral_request WHERE equipment_id = 10`,
      );
      expect(cycles.count).toBe(1);
    });

    it('still refuses a second request while the pending one has not expired', async () => {
      await submit(10, '2026-02-01');
      t.clock.set('2026-02-01');

      const res = await t
        .as(REQUESTER)
        .post('/deferral-requests')
        .send({
          equipmentId: 10,
          requestedDueDate: '2026-02-10',
          reason: 'Still waiting for parts',
        })
        .expect(422);

      expect(res.body.message).toMatch(/pending/i);
    });

    it('keeps the expired request pending when the new request is refused', async () => {
      const expired = await submit(10, '2026-02-01');
      t.clock.set('2026-02-02');

      // The current due date is still 2026-01-20, so this is valid by date
      // order but before today: refused, and the whole submit rolls back.
      await t
        .as(REQUESTER)
        .post('/deferral-requests')
        .send({
          equipmentId: 10,
          requestedDueDate: '2026-01-25',
          reason: 'Still waiting for parts',
        })
        .expect(422);

      expect(await rowOf(expired)).toMatchObject({ status: 'pending' });
    });
  });

  describe('Policy §4.2', () => {
    it('does not count a closed expired request as a deferral', async () => {
      const expired = await submit(20, '2026-02-01');
      t.clock.set('2026-02-02');
      await close(SUPERVISOR, expired).expect(200);
      const id = await submit(20, '2026-02-10'); // 21 days, first deferral

      const res = await t
        .as(SUPERVISOR)
        .get('/deferral-requests?status=pending')
        .expect(200);

      expect(res.body.items).toEqual([
        expect.objectContaining({ id, requiredLevel: 'standard' }),
      ]);
      await approve(SUPERVISOR, id).expect(200);
    });
  });
});
