import { TestApp } from './harness.js';

describe('GET /equipment', () => {
  let t: TestApp;

  beforeEach(async () => {
    t = await TestApp.start({ today: '2026-01-15' });
    await t.insertUsers({ id: 1, role: 'requester' });
  });

  afterEach(async () => {
    await t.close();
  });

  it('refuses a request without X-User-Id with 401', async () => {
    await t.as(null).get('/equipment').expect(401);
  });

  it('refuses an unknown user with 401', async () => {
    await t.as(999).get('/equipment').expect(401);
  });

  it.each(['abc', '1.5', '0', '-1', '99999999999'])(
    'refuses a malformed X-User-Id %j with 401',
    async (header) => {
      await t.as(header).get('/equipment').expect(401);
    },
  );

  it('lists equipment with its current due date, soonest first', async () => {
    await t.insertEquipment(
      {
        id: 10,
        tagNo: 'PMP-2001',
        name: 'Main Export Pump',
        location: 'Platform A - Deck 2',
        criticality: 'A',
        nextDueDate: '2026-02-01',
      },
      {
        id: 11,
        tagNo: 'HVC-6001',
        name: 'HVAC Unit',
        location: 'Platform A - Deck 3',
        criticality: 'C',
        nextDueDate: '2026-01-20',
      },
    );

    const res = await t.as(1).get('/equipment').expect(200);

    expect(res.body.items).toEqual([
      {
        id: 11,
        tagNo: 'HVC-6001',
        name: 'HVAC Unit',
        location: 'Platform A - Deck 3',
        criticality: 'C',
        currentDueDate: '2026-01-20',
        isOverdue: false,
      },
      {
        id: 10,
        tagNo: 'PMP-2001',
        name: 'Main Export Pump',
        location: 'Platform A - Deck 2',
        criticality: 'A',
        currentDueDate: '2026-02-01',
        isOverdue: false,
      },
    ]);
  });

  it('flags equipment whose current due date is before today as overdue', async () => {
    await t.insertEquipment(
      { id: 1, criticality: 'A', nextDueDate: '2026-01-14' },
      { id: 2, criticality: 'B', nextDueDate: '2026-01-15' },
    );

    const res = await t.as(1).get('/equipment').expect(200);
    const overdue = Object.fromEntries(
      res.body.items.map((e: { id: number; isOverdue: boolean }) => [
        e.id,
        e.isOverdue,
      ]),
    );
    expect(overdue).toEqual({ 1: true, 2: false });

    t.clock.set('2026-01-16');
    const later = await t.as(1).get('/equipment').expect(200);
    expect(
      later.body.items.every((e: { isOverdue: boolean }) => e.isOverdue),
    ).toBe(true);
  });
});
