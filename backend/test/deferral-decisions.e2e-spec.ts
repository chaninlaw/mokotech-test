import { TestApp } from './harness.js';

const REQUESTER = 1;
const OTHER_REQUESTER = 2;
const SUPERVISOR = 3;
const MANAGER = 5;

/** Every request in this file is standard (B and C); §4.2 routing is covered in over-limit.e2e-spec.ts. */
async function startWithData(): Promise<TestApp> {
  const t = await TestApp.start({ today: '2026-01-15' });
  await t.insertUsers(
    { id: REQUESTER, fullName: 'Somchai Thongdee', role: 'requester' },
    { id: OTHER_REQUESTER, fullName: 'Malee Srisuk', role: 'requester' },
    { id: SUPERVISOR, role: 'supervisor' },
    { id: MANAGER, role: 'department_manager' },
  );
  await t.insertEquipment(
    {
      id: 10,
      tagNo: 'P-101',
      name: 'Feed pump',
      location: 'Unit 1',
      criticality: 'B',
      nextDueDate: '2026-01-20',
    },
    { id: 11, criticality: 'C', nextDueDate: '2026-01-25' },
    { id: 12, criticality: 'C', nextDueDate: '2026-01-30' },
  );
  return t;
}

async function submit(
  t: TestApp,
  userId: number,
  equipmentId: number,
  requestedDueDate: string,
  reason = 'Spare parts late',
): Promise<number> {
  const res = await t
    .as(userId)
    .post('/deferral-requests')
    .send({ equipmentId, requestedDueDate, reason })
    .expect(201);
  return res.body.id as number;
}

describe('GET /deferral-requests?status=pending', () => {
  let t: TestApp;

  beforeEach(async () => {
    t = await startWithData();
  });

  afterEach(async () => {
    await t.close();
  });

  const list = (userId: number | null, query = '?status=pending') =>
    t.as(userId).get(`/deferral-requests${query}`);

  it('lists every pending request with equipment, requester, dates and reason', async () => {
    const first = await submit(
      t,
      REQUESTER,
      10,
      '2026-02-01',
      'Pump parts late',
    );
    const second = await submit(t, OTHER_REQUESTER, 11, '2026-02-10');

    const res = await list(SUPERVISOR).expect(200);

    expect(res.body.items).toEqual([
      {
        id: first,
        equipment: {
          id: 10,
          tagNo: 'P-101',
          name: 'Feed pump',
          location: 'Unit 1',
          criticality: 'B',
          currentDueDate: '2026-01-20',
        },
        requester: { id: REQUESTER, fullName: 'Somchai Thongdee' },
        previousDueDate: '2026-01-20',
        requestedDueDate: '2026-02-01',
        reason: 'Pump parts late',
        createdAt: expect.any(String),
        requiredLevel: 'standard',
        isExpired: false,
        canDecide: true,
      },
      expect.objectContaining({
        id: second,
        requester: { id: OTHER_REQUESTER, fullName: 'Malee Srisuk' },
      }),
    ]);
  });

  it('leaves out decided requests', async () => {
    const approved = await submit(t, REQUESTER, 10, '2026-02-01');
    const rejected = await submit(t, REQUESTER, 11, '2026-02-01');
    const pending = await submit(t, REQUESTER, 12, '2026-02-01');
    await t
      .as(SUPERVISOR)
      .post(`/deferral-requests/${approved}/approve`)
      .expect(200);
    await t
      .as(SUPERVISOR)
      .post(`/deferral-requests/${rejected}/reject`)
      .send({ decisionNote: 'No' })
      .expect(200);

    const res = await list(SUPERVISOR).expect(200);

    expect(res.body.items.map((r: { id: number }) => r.id)).toEqual([pending]);
  });

  it.each([
    ['requester', REQUESTER],
    ['department manager', MANAGER],
  ])(
    'lets a %s list but marks standard requests as not theirs to decide',
    async (_, userId) => {
      await submit(t, REQUESTER, 10, '2026-02-01');

      const res = await list(userId).expect(200);

      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0]).toMatchObject({
        requiredLevel: 'standard',
        canDecide: false,
      });
    },
  );

  it('marks requests decidable for a user granted deferral.approve', async () => {
    await submit(t, REQUESTER, 10, '2026-02-01');
    await t.grant(REQUESTER, 'deferral.approve');

    const res = await list(REQUESTER).expect(200);

    expect(res.body.items[0]).toMatchObject({ canDecide: true });
  });

  it('refuses a list without X-User-Id with 401', async () => {
    await list(null).expect(401);
  });

  it.each(['', '?status=approved', '?status=bogus'])(
    'refuses an unsupported status filter (%s) with 400',
    async (query) => {
      await list(SUPERVISOR, query).expect(400);
    },
  );
});

describe('POST /deferral-requests/:id/approve', () => {
  let t: TestApp;
  let id: number;

  beforeEach(async () => {
    t = await startWithData();
    id = await submit(t, REQUESTER, 10, '2026-02-01');
  });

  afterEach(async () => {
    await t.close();
  });

  const approve = (userId: number | null, requestId: number | string = id) =>
    t.as(userId).post(`/deferral-requests/${requestId}/approve`);

  it('approves, records the decider and moves the current due date', async () => {
    const res = await approve(SUPERVISOR).expect(200);

    expect(res.body).toMatchObject({
      id,
      status: 'approved',
      decidedById: SUPERVISOR,
      decidedAt: expect.any(String),
      decisionNote: null,
    });
    const [row] = await t.query(
      `SELECT status, decided_by, decided_at IS NOT NULL AS has_decided_at, decision_note
         FROM deferral_request WHERE id = $1`,
      [id],
    );
    expect(row).toEqual({
      status: 'approved',
      decided_by: SUPERVISOR,
      has_decided_at: true,
      decision_note: null,
    });
    const [equipment] = await t.query(
      `SELECT next_due_date::text FROM equipment WHERE id = 10`,
    );
    expect(equipment).toEqual({ next_due_date: '2026-02-01' });
  });

  it('shows the moved date on the equipment list', async () => {
    await approve(SUPERVISOR).expect(200);

    const res = await t.as(REQUESTER).get('/equipment').expect(200);

    expect(res.body.items).toContainEqual(
      expect.objectContaining({ id: 10, currentDueDate: '2026-02-01' }),
    );
  });

  it.each([
    ['requester', REQUESTER],
    ['department manager', MANAGER],
  ])('refuses a %s with 403 and changes nothing', async (_, userId) => {
    await approve(userId).expect(403);

    const [row] = await t.query(
      `SELECT r.status, e.next_due_date::text
         FROM deferral_request r JOIN equipment e ON e.id = r.equipment_id
        WHERE r.id = $1`,
      [id],
    );
    expect(row).toEqual({ status: 'pending', next_due_date: '2026-01-20' });
  });

  it('lets a user granted deferral.approve approve', async () => {
    await t.grant(REQUESTER, 'deferral.approve');

    const res = await approve(REQUESTER).expect(200);

    expect(res.body).toMatchObject({
      status: 'approved',
      decidedById: REQUESTER,
    });
  });

  it('refuses approving an already-approved request with 422', async () => {
    await approve(SUPERVISOR).expect(200);

    const res = await approve(SUPERVISOR).expect(422);

    expect(res.body.message).toMatch(/already/i);
  });

  it('refuses approving a rejected request with 422 and keeps the due date', async () => {
    await t
      .as(SUPERVISOR)
      .post(`/deferral-requests/${id}/reject`)
      .send({ decisionNote: 'No' })
      .expect(200);

    await approve(SUPERVISOR).expect(422);

    const [equipment] = await t.query(
      `SELECT next_due_date::text FROM equipment WHERE id = 10`,
    );
    expect(equipment).toEqual({ next_due_date: '2026-01-20' });
  });

  it('refuses an unknown request with 404', async () => {
    await approve(SUPERVISOR, 999).expect(404);
  });

  it.each(['abc', '0', '-1', '1.5', '99999999999'])(
    'refuses a malformed id (%s) with 400',
    async (bad) => {
      await approve(SUPERVISOR, bad).expect(400);
    },
  );

  it('refuses a request without X-User-Id with 401', async () => {
    await approve(null).expect(401);
  });

  it('lets exactly one of two simultaneous approvals succeed', async () => {
    const results = await Promise.all([
      approve(SUPERVISOR),
      approve(SUPERVISOR),
    ]);

    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      200, 422,
    ]);
    const [row] = await t.query(
      `SELECT status, decided_by FROM deferral_request WHERE id = $1`,
      [id],
    );
    expect(row).toEqual({ status: 'approved', decided_by: SUPERVISOR });
  });

  it('lets exactly one of a simultaneous approval and rejection succeed', async () => {
    const results = await Promise.all([
      approve(SUPERVISOR),
      t
        .as(SUPERVISOR)
        .post(`/deferral-requests/${id}/reject`)
        .send({ decisionNote: 'No' }),
    ]);

    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      200, 422,
    ]);
    const [row] = await t.query(
      `SELECT r.status, e.next_due_date::text
         FROM deferral_request r JOIN equipment e ON e.id = r.equipment_id
        WHERE r.id = $1`,
      [id],
    );
    // The due date moved exactly when the approval was the one that won.
    expect(row.next_due_date).toBe(
      row.status === 'approved' ? '2026-02-01' : '2026-01-20',
    );
  });
});

describe('POST /deferral-requests/:id/reject', () => {
  let t: TestApp;
  let id: number;

  beforeEach(async () => {
    t = await startWithData();
    id = await submit(t, REQUESTER, 10, '2026-02-01');
  });

  afterEach(async () => {
    await t.close();
  });

  const reject = (userId: number | null, body: unknown, requestId = id) =>
    t
      .as(userId)
      .post(`/deferral-requests/${requestId}/reject`)
      .send(body as object);

  it('rejects with a trimmed note, records the decider and keeps the due date', async () => {
    const res = await reject(SUPERVISOR, {
      decisionNote: '  Schedule the inspection as planned  ',
    }).expect(200);

    expect(res.body).toMatchObject({
      id,
      status: 'rejected',
      decidedById: SUPERVISOR,
      decidedAt: expect.any(String),
      decisionNote: 'Schedule the inspection as planned',
    });
    const [row] = await t.query(
      `SELECT r.status, r.decided_by, r.decided_at IS NOT NULL AS has_decided_at,
              r.decision_note, e.next_due_date::text
         FROM deferral_request r JOIN equipment e ON e.id = r.equipment_id
        WHERE r.id = $1`,
      [id],
    );
    expect(row).toEqual({
      status: 'rejected',
      decided_by: SUPERVISOR,
      has_decided_at: true,
      decision_note: 'Schedule the inspection as planned',
      next_due_date: '2026-01-20',
    });
  });

  it.each([
    ['missing', {}],
    ['empty', { decisionNote: '' }],
    ['whitespace-only', { decisionNote: '   ' }],
    ['not a string', { decisionNote: 42 }],
  ])(
    'refuses a %s note with 400 and leaves the request pending',
    async (_, body) => {
      const res = await reject(SUPERVISOR, body).expect(400);

      expect(res.body.message).toMatch(/decisionNote/);
      const [row] = await t.query(
        `SELECT status FROM deferral_request WHERE id = $1`,
        [id],
      );
      expect(row).toEqual({ status: 'pending' });
    },
  );

  it.each([
    ['requester', REQUESTER],
    ['department manager', MANAGER],
  ])('refuses a %s with 403', async (_, userId) => {
    await reject(userId, { decisionNote: 'No' }).expect(403);
  });

  it('checks the permission before validating the note', async () => {
    await reject(REQUESTER, {}).expect(403);
  });

  it('refuses rejecting an already-decided request with 422', async () => {
    await t.as(SUPERVISOR).post(`/deferral-requests/${id}/approve`).expect(200);

    await reject(SUPERVISOR, { decisionNote: 'Too late' }).expect(422);

    const [row] = await t.query(
      `SELECT status, decision_note FROM deferral_request WHERE id = $1`,
      [id],
    );
    expect(row).toEqual({ status: 'approved', decision_note: null });
  });

  it('refuses an unknown request with 404', async () => {
    await reject(SUPERVISOR, { decisionNote: 'No' }, 999).expect(404);
  });
});
