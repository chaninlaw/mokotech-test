import { TestApp } from './harness.js';

const REQUESTER = 1;
const SUPERVISOR = 3;
const MANAGER = 5;

describe('POST /deferral-requests', () => {
  let t: TestApp;

  beforeEach(async () => {
    t = await TestApp.start({ today: '2026-01-15' });
    await t.insertUsers(
      { id: REQUESTER, role: 'requester' },
      { id: SUPERVISOR, role: 'supervisor' },
      { id: MANAGER, role: 'department_manager' },
    );
    await t.insertEquipment(
      { id: 10, criticality: 'A', nextDueDate: '2026-01-20' },
      // Overdue: current due date is before today.
      { id: 11, criticality: 'B', nextDueDate: '2026-01-05' },
    );
  });

  afterEach(async () => {
    await t.close();
  });

  const submit = (userId: number | null, body: Record<string, unknown>) =>
    t.as(userId).post('/deferral-requests').send(body);

  const valid = {
    equipmentId: 10,
    requestedDueDate: '2026-02-01',
    reason: 'Spare parts late',
  };

  it('creates a pending request and opens a cycle at the current due date', async () => {
    const res = await submit(REQUESTER, valid).expect(201);

    expect(res.body).toMatchObject({
      id: expect.any(Number),
      equipmentId: 10,
      requestedById: REQUESTER,
      previousDueDate: '2026-01-20',
      requestedDueDate: '2026-02-01',
      reason: 'Spare parts late',
      status: 'pending',
    });

    const [row] = await t.query(
      `SELECT r.status, r.requested_by, r.previous_due_date::text, r.requested_due_date::text,
              r.decided_by, r.decided_at, c.original_due_date::text, c.closed_at
         FROM deferral_request r JOIN inspection_cycle c ON c.id = r.cycle_id
        WHERE r.id = $1`,
      [res.body.id],
    );
    expect(row).toEqual({
      status: 'pending',
      requested_by: REQUESTER,
      previous_due_date: '2026-01-20',
      requested_due_date: '2026-02-01',
      decided_by: null,
      decided_at: null,
      original_due_date: '2026-01-20',
      closed_at: null,
    });
    // Submitting does not move the current due date.
    const [eq] = await t.query(
      `SELECT next_due_date::text FROM equipment WHERE id = 10`,
    );
    expect(eq.next_due_date).toBe('2026-01-20');
  });

  it('trims the reason before storing it', async () => {
    const res = await submit(REQUESTER, {
      ...valid,
      reason: '  Spare parts late \n',
    }).expect(201);
    expect(res.body.reason).toBe('Spare parts late');
  });

  it('refuses a request without X-User-Id with 401', async () => {
    await submit(null, valid).expect(401);
  });

  it.each([
    ['supervisor', SUPERVISOR],
    ['department manager', MANAGER],
  ])(
    'refuses a %s without deferral.request with 403',
    async (_role, userId) => {
      await submit(userId, valid).expect(403);
      expect(await t.query(`SELECT id FROM deferral_request`)).toEqual([]);
    },
  );

  it('lets a supervisor granted deferral.request through user_attribute submit', async () => {
    await t.grant(SUPERVISOR, 'deferral.request');
    const res = await submit(SUPERVISOR, valid).expect(201);
    expect(res.body.requestedById).toBe(SUPERVISOR);
  });

  it('checks the permission before validating the body', async () => {
    await submit(SUPERVISOR, {}).expect(403);
  });

  it.each([
    ['an empty reason', { reason: '' }],
    ['a whitespace-only reason', { reason: ' \t\n ' }],
    ['a missing reason', { reason: undefined }],
    ['a non-string reason', { reason: 42 }],
    ['a missing date', { requestedDueDate: undefined }],
    ['a badly formatted date', { requestedDueDate: '01/02/2026' }],
    ['a date with a time', { requestedDueDate: '2026-02-01T00:00:00Z' }],
    ['an impossible date', { requestedDueDate: '2026-02-30' }],
    ['a missing equipment id', { equipmentId: undefined }],
    ['a non-integer equipment id', { equipmentId: '10' }],
    ['a zero equipment id', { equipmentId: 0 }],
  ])('refuses %s with 400', async (_case, override) => {
    const res = await submit(REQUESTER, { ...valid, ...override }).expect(400);
    expect(res.body.message).toEqual(expect.any(String));
    expect(await t.query(`SELECT id FROM deferral_request`)).toEqual([]);
  });

  it('refuses unknown equipment with 404', async () => {
    await submit(REQUESTER, { ...valid, equipmentId: 999 }).expect(404);
  });

  it.each([
    ['equal to', '2026-01-20'],
    ['before', '2026-01-19'],
  ])(
    'refuses a new date %s the current due date with 422',
    async (_case, date) => {
      const res = await submit(REQUESTER, {
        ...valid,
        requestedDueDate: date,
      }).expect(422);
      expect(res.body.message).toMatch(/current due date/i);
      expect(await t.query(`SELECT id FROM inspection_cycle`)).toEqual([]);
    },
  );

  it('refuses a new date before today on overdue equipment with 422', async () => {
    // After the current due date (2026-01-05) but before today (2026-01-15).
    const res = await submit(REQUESTER, {
      ...valid,
      equipmentId: 11,
      requestedDueDate: '2026-01-14',
    }).expect(422);
    expect(res.body.message).toMatch(/today/i);
  });

  it('accepts today as the new date for overdue equipment', async () => {
    await submit(REQUESTER, {
      ...valid,
      equipmentId: 11,
      requestedDueDate: '2026-01-15',
    }).expect(201);
  });

  it('uses the clock in Asia/Bangkok for "today"', async () => {
    t.clock.set('2026-01-16');
    await submit(REQUESTER, {
      ...valid,
      equipmentId: 11,
      requestedDueDate: '2026-01-15',
    }).expect(422);
  });

  it('refuses a second request while one is pending with 422', async () => {
    await submit(REQUESTER, valid).expect(201);
    const res = await submit(REQUESTER, {
      ...valid,
      requestedDueDate: '2026-02-05',
    }).expect(422);
    expect(res.body.message).toMatch(/pending/i);

    const rows = await t.query(
      `SELECT id FROM deferral_request WHERE equipment_id = 10`,
    );
    expect(rows).toHaveLength(1);
  });

  it('lets pending requests on different equipment coexist', async () => {
    await submit(REQUESTER, valid).expect(201);
    await submit(REQUESTER, {
      ...valid,
      equipmentId: 11,
      requestedDueDate: '2026-01-20',
    }).expect(201);
  });

  it('reuses the open cycle for a later request on the same equipment', async () => {
    const first = await submit(REQUESTER, valid).expect(201);
    // Decide the first one outside the API (approving is a later ticket).
    await t.query(
      `UPDATE deferral_request SET status = 'rejected', decided_by = $1, decided_at = now(), decision_note = 'no'
        WHERE id = $2`,
      [SUPERVISOR, first.body.id],
    );

    const second = await submit(REQUESTER, {
      ...valid,
      requestedDueDate: '2026-02-05',
    }).expect(201);

    const cycles = await t.query<{ id: number }>(
      `SELECT id FROM inspection_cycle`,
    );
    expect(cycles).toHaveLength(1);
    const rows = await t.query<{ cycle_id: number }>(
      `SELECT cycle_id FROM deferral_request WHERE id IN ($1, $2)`,
      [first.body.id, second.body.id],
    );
    expect(rows.map((r) => r.cycle_id)).toEqual([cycles[0].id, cycles[0].id]);
  });

  it('lets exactly one of two simultaneous submits succeed', async () => {
    const results = await Promise.all([
      submit(REQUESTER, valid),
      submit(REQUESTER, { ...valid, requestedDueDate: '2026-02-05' }),
    ]);

    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([201, 422]);
    expect(await t.query(`SELECT id FROM deferral_request`)).toHaveLength(1);
    expect(await t.query(`SELECT id FROM inspection_cycle`)).toHaveLength(1);
  });
});

describe('deferral schema constraints', () => {
  let t: TestApp;

  beforeEach(async () => {
    t = await TestApp.start();
    await t.insertUsers({ id: 1, role: 'requester' });
    await t.insertEquipment({
      id: 10,
      criticality: 'A',
      nextDueDate: '2026-01-20',
    });
  });

  afterEach(async () => {
    await t.close();
  });

  const openCycle = async () => {
    const [c] = await t.query<{ id: number }>(
      `INSERT INTO inspection_cycle (equipment_id, original_due_date) VALUES (10, '2026-01-20') RETURNING id`,
    );
    return c.id;
  };

  const insertRequest = (
    cycleId: number,
    status: string,
    decidedAt: string | null,
  ) =>
    t.query(
      `INSERT INTO deferral_request
         (cycle_id, equipment_id, requested_by, previous_due_date, requested_due_date, reason, status, decided_at)
       VALUES ($1, 10, 1, '2026-01-20', '2026-02-01', 'r', $2, $3)`,
      [cycleId, status, decidedAt],
    );

  it('allows only one open cycle per equipment', async () => {
    await openCycle();
    await expect(openCycle()).rejects.toThrow(
      /inspection_cycle_one_open_per_equipment/,
    );
  });

  it('allows only one pending request per equipment', async () => {
    const cycle = await openCycle();
    await insertRequest(cycle, 'pending', null);
    await expect(insertRequest(cycle, 'pending', null)).rejects.toThrow(
      /deferral_request_one_pending_per_equipment/,
    );
    await insertRequest(cycle, 'rejected', '2026-01-16T00:00:00Z');
  });

  it('rejects an unknown status', async () => {
    const cycle = await openCycle();
    await expect(
      insertRequest(cycle, 'cancelled', '2026-01-16T00:00:00Z'),
    ).rejects.toThrow(/deferral_request_status_check/);
  });

  it.each([
    ['pending with a decision time', 'pending', '2026-01-16T00:00:00Z'],
    ['decided without a decision time', 'approved', null],
  ])('rejects a request %s', async (_case, status, decidedAt) => {
    const cycle = await openCycle();
    await expect(insertRequest(cycle, status, decidedAt)).rejects.toThrow(
      /deferral_request_decided_at_iff_decided/,
    );
  });

  it('seeds the role presets', async () => {
    const rows = await t.query(
      `SELECT role, attribute FROM role_attribute ORDER BY role`,
    );
    expect(rows).toEqual([
      { role: 'department_manager', attribute: 'deferral.approve_over_limit' },
      { role: 'requester', attribute: 'deferral.request' },
      { role: 'supervisor', attribute: 'deferral.approve' },
    ]);
  });
});
