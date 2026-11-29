import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/cli.ts', 'src/types.ts'],
      thresholds: {
        'src/classifier.ts': { lines: 85, functions: 85, statements: 85, branches: 80 },
        'src/grouping.ts': { lines: 85, functions: 85, statements: 85, branches: 80 },
      },
    },
  },
});
