import { TestApp } from './harness.js';

const REQUESTER = 1;
const SUPERVISOR = 3;
const MANAGER = 5;

/** Equipment 20 is Criticality A, 21 is B; both are due 2026-01-20, the original due date of their first cycle. */
async function startWithData(): Promise<TestApp> {
  const t = await TestApp.start({ today: '2026-01-15' });
  await t.insertUsers(
    { id: REQUESTER, role: 'requester' },
    { id: SUPERVISOR, role: 'supervisor' },
    { id: MANAGER, role: 'department_manager' },
  );
  await t.insertEquipment(
    { id: 20, criticality: 'A', nextDueDate: '2026-01-20' },
    { id: 21, criticality: 'B', nextDueDate: '2026-01-20' },
  );
  return t;
}

describe('Policy §4.2: over-limit requests', () => {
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

  const reject = (userId: number, id: number) =>
    t
      .as(userId)
      .post(`/deferral-requests/${id}/reject`)
      .send({ decisionNote: 'No' });

  async function pendingAs(
    userId: number,
    id: number,
  ): Promise<{ requiredLevel: string; canDecide: boolean }> {
    const res = await t
      .as(userId)
      .get('/deferral-requests?status=pending')
      .expect(200);
    const row = (
      res.body.items as {
        id: number;
        requiredLevel: string;
        canDecide: boolean;
      }[]
    ).find((r) => r.id === id);
    if (!row) throw new Error(`Request ${id} is not pending`);
    return { requiredLevel: row.requiredLevel, canDecide: row.canDecide };
  }

  async function expectOverLimit(id: number): Promise<void> {
    expect(await pendingAs(SUPERVISOR, id)).toEqual({
      requiredLevel: 'over_limit',
      canDecide: false,
    });
    expect(await pendingAs(MANAGER, id)).toEqual({
      requiredLevel: 'over_limit',
      canDecide: true,
    });
  }

  async function expectStandard(id: number): Promise<void> {
    expect(await pendingAs(SUPERVISOR, id)).toEqual({
      requiredLevel: 'standard',
      canDecide: true,
    });
    expect(await pendingAs(MANAGER, id)).toEqual({
      requiredLevel: 'standard',
      canDecide: false,
    });
  }

  it('lets a supervisor approve the first A request and sends the second to a department manager', async () => {
    const first = await submit(20, '2026-02-01');
    await expectStandard(first);
    await approve(SUPERVISOR, first).expect(200);

    const second = await submit(20, '2026-02-05');
    await expectOverLimit(second);
    const refused = await approve(SUPERVISOR, second).expect(403);
    expect(refused.body.message).toBe(
      'Requires the deferral.approve_over_limit attribute',
    );
    await approve(MANAGER, second).expect(200);

    const [equipment] = await t.query<{ next_due_date: string }>(
      `SELECT to_char(next_due_date, 'YYYY-MM-DD') AS next_due_date FROM equipment WHERE id = 20`,
    );
    expect(equipment.next_due_date).toBe('2026-02-05');
  });

  it('needs a department manager to reject an over-limit request too', async () => {
    const id = await submit(20, '2026-02-20');

    await reject(SUPERVISOR, id).expect(403);
    await reject(MANAGER, id).expect(200);
  });

  it('sends an A request more than 30 days past the original due date to a department manager', async () => {
    const id = await submit(20, '2026-02-20'); // 31 days

    await expectOverLimit(id);
    await approve(SUPERVISOR, id).expect(403);
    await approve(MANAGER, id).expect(200);
  });

  it('keeps an A request exactly 30 days past the original due date standard', async () => {
    const id = await submit(20, '2026-02-19');

    await expectStandard(id);
    await approve(MANAGER, id).expect(403);
    await approve(SUPERVISOR, id).expect(200);
  });

  it('refuses a department manager deciding a standard request with 403', async () => {
    const id = await submit(21, '2026-06-01');

    await expectStandard(id);
    const refused = await approve(MANAGER, id).expect(403);
    expect(refused.body.message).toBe(
      'Requires the deferral.approve attribute',
    );
    await reject(MANAGER, id).expect(403);
  });

  it('keeps B requests standard however many deferrals the cycle has', async () => {
    await approve(SUPERVISOR, await submit(21, '2026-02-01')).expect(200);
    const id = await submit(21, '2026-06-01');

    await expectStandard(id);
  });

  it('does not count a rejected request as a deferral', async () => {
    await reject(SUPERVISOR, await submit(20, '2026-02-01')).expect(200);
    const id = await submit(20, '2026-02-05');

    await expectStandard(id);
    await approve(SUPERVISOR, id).expect(200);
  });

  it('does not count an expired request as a deferral', async () => {
    const expired = await submit(20, '2026-02-01');
    await t.query(
      `UPDATE deferral_request SET status = 'expired', decided_at = now() WHERE id = $1`,
      [expired],
    );
    const id = await submit(20, '2026-02-05');

    await expectStandard(id);
  });

  it('counts deferrals approved while the equipment was B once it becomes A', async () => {
    await approve(SUPERVISOR, await submit(21, '2026-02-01')).expect(200);
    await t.query(`UPDATE equipment SET criticality = 'A' WHERE id = 21`);
    const id = await submit(21, '2026-02-05');

    await expectOverLimit(id);
    await approve(SUPERVISOR, id).expect(403);
    await approve(MANAGER, id).expect(200);
  });

  it('reads criticality when the request is decided, not when it was submitted', async () => {
    const id = await submit(21, '2026-03-01'); // 40 days, standard while B
    await expectStandard(id);
    await t.query(`UPDATE equipment SET criticality = 'A' WHERE id = 21`);

    await expectOverLimit(id);
    await approve(SUPERVISOR, id).expect(403);
  });
});
