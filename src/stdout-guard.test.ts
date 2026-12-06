import { describe, expect, it, vi } from 'vitest';
import { PACKAGE_NAME } from './version.js';

describe('stdout-guard', () => {
  it('redirects console.log to stderr with a prefix', async () => {
    const original = console.log;
    const written: string[] = [];
    const spy = vi.spyOn(process.stderr, 'write').mockImplementation((chunk: unknown) => {
      written.push(String(chunk));
      return true;
    });

    try {
      await import('./stdout-guard.js');
      console.log('unexpected output', 42);

      expect(written.join('')).toContain(`[${PACKAGE_NAME}][stdout-guard] unexpected output 42`);
    } finally {
      spy.mockRestore();
      // The override is permanent in production, but the test process still needs the original console.log.
      console.log = original;
    }
  });
});
