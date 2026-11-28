import { TestApp } from './harness.js';

describe('GET /users', () => {
  let t: TestApp;

  beforeEach(async () => {
    t = await TestApp.start();
    await t.insertUsers(
      { id: 3, username: 'wichai.k', fullName: 'Wichai Kaewsri', role: 'supervisor' },
      { id: 1, username: 'somchai.t', fullName: 'Somchai Thongdee', role: 'requester' },
    );
  });

  afterEach(async () => {
    await t.close();
  });

  // Public on purpose: the user switcher needs the list before anyone is picked.
  it('lists users for the switcher without X-User-Id', async () => {
    const res = await t.as(null).get('/users').expect(200);

    expect(res.body).toEqual([
      { id: 1, username: 'somchai.t', fullName: 'Somchai Thongdee', role: 'requester' },
      { id: 3, username: 'wichai.k', fullName: 'Wichai Kaewsri', role: 'supervisor' },
    ]);
  });
});
