import { TestApp } from './harness.js';

const REQUESTER = 1;
const SUPERVISOR = 3;

type Row = { id: number };
const ids = (body: { items: Row[] }) => body.items.map((r) => r.id);

describe('GET /equipment paging', () => {
  let t: TestApp;

  beforeEach(async () => {
    t = await TestApp.start({ today: '2026-01-15' });
    await t.insertUsers({ id: REQUESTER, role: 'requester' });
    await t.insertEquipment(
      {
        id: 1,
        tagNo: 'PMP-1',
        name: 'Pump',
        location: 'Deck 1',
        criticality: 'A',
        nextDueDate: '2026-01-10',
      },
      {
        id: 2,
        tagNo: 'PMP-2',
        name: 'Pump',
        location: 'Deck 2',
        criticality: 'B',
        nextDueDate: '2026-01-15',
      },
      {
        id: 3,
        tagNo: 'VLV-1',
        name: 'Valve 100%',
        location: 'Deck 1',
        criticality: 'C',
        nextDueDate: '2026-01-22',
      },
      {
        id: 4,
        tagNo: 'VLV-2',
        name: 'Valve',
        location: 'Deck 3',
        criticality: 'C',
        nextDueDate: '2026-01-23',
      },
      {
        id: 5,
        tagNo: 'HVC-1',
        name: 'HVAC',
        location: 'Deck 3',
        criticality: 'B',
        nextDueDate: '2026-03-01',
      },
    );
  });

  afterEach(async () => {
    await t.close();
  });

  const list = (query = '') => t.as(REQUESTER).get(`/equipment${query}`);

  it('returns one page with the total, soonest due first', async () => {
    const first = await list('?pageSize=2').expect(200);
    const third = await list('?pageSize=2&page=3').expect(200);

    expect(first.body).toMatchObject({ total: 5, page: 1, pageSize: 2 });
    expect(ids(first.body)).toEqual([1, 2]);
    expect(ids(third.body)).toEqual([5]);
  });

  it('defaults to 10 per page', async () => {
    const res = await list().expect(200);

    expect(res.body).toMatchObject({ total: 5, page: 1, pageSize: 10 });
    expect(res.body.items).toHaveLength(5);
  });

  it('returns no items past the last page, with the real total', async () => {
    const res = await list('?page=9').expect(200);

    expect(res.body).toMatchObject({ items: [], total: 5, page: 9 });
  });

  it('counts overdue and due-soon equipment over the whole list, whatever the page or search', async () => {
    // 1 is overdue; 2 (today), 3 (+7) and not 4 (+8) are due soon.
    const summary = { overdue: 1, dueSoon: 2 };

    expect((await list('?pageSize=1&page=4').expect(200)).body.summary).toEqual(
      summary,
    );
    expect((await list('?q=hvac').expect(200)).body.summary).toEqual(summary);
  });

  it('searches tag, name and location, ignoring case', async () => {
    expect(ids((await list('?q=vlv').expect(200)).body)).toEqual([3, 4]);
    expect(ids((await list('?q=PUMP').expect(200)).body)).toEqual([1, 2]);
    const byLocation = await list('?q=deck%203').expect(200);
    expect(ids(byLocation.body)).toEqual([4, 5]);
    expect(byLocation.body.total).toBe(2);
  });

  it('takes % and _ in the search literally', async () => {
    expect(ids((await list('?q=100%25').expect(200)).body)).toEqual([3]);
    expect(ids((await list('?q=_').expect(200)).body)).toEqual([]);
  });

  it('sorts by a column, - for descending, with id breaking ties', async () => {
    expect(ids((await list('?sort=tagNo').expect(200)).body)).toEqual([
      5, 1, 2, 3, 4,
    ]);
    expect(ids((await list('?sort=-currentDueDate').expect(200)).body)).toEqual(
      [5, 4, 3, 2, 1],
    );
    // Same name: location decides, then id.
    expect(ids((await list('?sort=equipment').expect(200)).body)).toEqual([
      5, 1, 2, 4, 3,
    ]);
    expect(ids((await list('?sort=criticality').expect(200)).body)).toEqual([
      1, 2, 5, 3, 4,
    ]);
  });

  it.each([
    '?page=0',
    '?page=abc',
    '?pageSize=0',
    '?pageSize=101',
    '?pageSize=1.5',
    '?sort=name',
    '?sort=--tagNo',
    '?q=a&q=b',
  ])('refuses %s with 400', async (query) => {
    await list(query).expect(400);
  });

  it('accepts the largest page size', async () => {
    await list('?pageSize=100').expect(200);
  });
});

describe('GET /equipment/:id', () => {
  let t: TestApp;

  beforeEach(async () => {
    t = await TestApp.start({ today: '2026-01-15' });
    await t.insertUsers({ id: REQUESTER, role: 'requester' });
    await t.insertEquipment({
      id: 7,
      tagNo: 'PMP-7',
      name: 'Pump',
      location: 'Deck 1',
      criticality: 'A',
      nextDueDate: '2026-01-14',
    });
  });

  afterEach(async () => {
    await t.close();
  });

  it('returns one equipment', async () => {
    const res = await t.as(REQUESTER).get('/equipment/7').expect(200);

    expect(res.body).toEqual({
      id: 7,
      tagNo: 'PMP-7',
      name: 'Pump',
      location: 'Deck 1',
      criticality: 'A',
      currentDueDate: '2026-01-14',
      isOverdue: true,
    });
  });

  it('returns 404 for an unknown id and 400 for a malformed one', async () => {
    await t.as(REQUESTER).get('/equipment/8').expect(404);
    await t.as(REQUESTER).get('/equipment/abc').expect(400);
  });

  it('refuses a request without X-User-Id with 401', async () => {
    await t.as(null).get('/equipment/7').expect(401);
  });
});

describe('GET /deferral-requests?status=pending paging', () => {
  let t: TestApp;

  beforeEach(async () => {
    t = await TestApp.start({ today: '2026-01-15' });
    await t.insertUsers(
      { id: REQUESTER, fullName: 'Somchai Thongdee', role: 'requester' },
      { id: 2, fullName: 'Malee Srisuk', role: 'requester' },
      { id: SUPERVISOR, role: 'supervisor' },
    );
    await t.insertEquipment(
      { id: 10, tagNo: 'P-10', criticality: 'A', nextDueDate: '2026-01-20' },
      { id: 11, tagNo: 'P-11', criticality: 'B', nextDueDate: '2026-01-20' },
      { id: 12, tagNo: 'P-12', criticality: 'C', nextDueDate: '2026-01-20' },
    );
  });

  afterEach(async () => {
    await t.close();
  });

  async function submit(
    userId: number,
    equipmentId: number,
    requestedDueDate: string,
    reason: string,
  ) {
    const res = await t
      .as(userId)
      .post('/deferral-requests')
      .send({ equipmentId, requestedDueDate, reason })
      .expect(201);
    return res.body.id as number;
  }

  const list = (query = '') =>
    t.as(SUPERVISOR).get(`/deferral-requests?status=pending${query}`);

  it('pages oldest first and counts decidable requests over the whole list', async () => {
    // 41 days past the original due date on an A: over-limit, not the supervisor's.
    const overLimit = await submit(
      REQUESTER,
      10,
      '2026-03-02',
      'Waiting on vendor',
    );
    const second = await submit(2, 11, '2026-02-01', 'Crane busy');
    const third = await submit(REQUESTER, 12, '2026-01-25', 'Shutdown moved');

    const first = await list('&pageSize=2').expect(200);
    const last = await list('&pageSize=2&page=2').expect(200);

    expect(ids(first.body)).toEqual([overLimit, second]);
    expect(ids(last.body)).toEqual([third]);
    expect(first.body).toMatchObject({ total: 3, page: 1, pageSize: 2 });
    expect(first.body.items[0]).toMatchObject({
      requiredLevel: 'over_limit',
      canDecide: false,
    });
    expect(first.body.summary).toEqual({ pending: 3, decidable: 2 });
    expect(last.body.summary).toEqual({ pending: 3, decidable: 2 });
  });

  it('searches tag, reason and requester; the summary ignores the search', async () => {
    const pump = await submit(REQUESTER, 10, '2026-02-01', 'Waiting on vendor');
    const crane = await submit(2, 11, '2026-02-01', 'Crane busy');

    expect(ids((await list('&q=p-10').expect(200)).body)).toEqual([pump]);
    expect(ids((await list('&q=CRANE').expect(200)).body)).toEqual([crane]);
    const byRequester = await list('&q=malee').expect(200);
    expect(ids(byRequester.body)).toEqual([crane]);
    expect(byRequester.body).toMatchObject({
      total: 1,
      summary: { pending: 2 },
    });
  });

  it('sorts by requested date or equipment tag', async () => {
    const a = await submit(REQUESTER, 10, '2026-02-05', 'x');
    const b = await submit(REQUESTER, 11, '2026-01-25', 'x');
    const c = await submit(REQUESTER, 12, '2026-02-01', 'x');

    expect(
      ids((await list('&sort=requestedDueDate').expect(200)).body),
    ).toEqual([b, c, a]);
    expect(ids((await list('&sort=-equipment').expect(200)).body)).toEqual([
      c,
      b,
      a,
    ]);
  });

  it.each(['&sort=requiredLevel', '&page=0', '&pageSize=500'])(
    'refuses %s with 400',
    async (query) => {
      await list(query).expect(400);
    },
  );
});
