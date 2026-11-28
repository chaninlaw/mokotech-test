import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['src/**/*.spec.ts', 'test/**/*.e2e-spec.ts'],
    // Every e2e file shares one real database, so files run one at a time.
    fileParallelism: false,
    globalSetup: ['./test/global-setup.ts'],
  },
});
