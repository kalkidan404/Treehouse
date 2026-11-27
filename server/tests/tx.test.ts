import { describe, expect, it, vi } from 'vitest';
import { withTransaction } from '../src/lib/tx.js';

describe('withTransaction', () => {
  it('passes explicit maxWait and timeout options and executes afterCommit hooks after commit', async () => {
    const order: string[] = [];
    const fakeTx = {} as never;
    const fakeClient = {
      $transaction: vi.fn(async (fn: (tx: never) => Promise<string>) => {
        order.push('tx:start');
        const result = await fn(fakeTx);
        order.push('tx:commit');
        return result;
      }),
    } as never;

    const result = await withTransaction(async (_tx, ctx) => {
      ctx.afterCommit(() => {
        order.push('afterCommit');
      });
      return 'ok';
    }, fakeClient);

    expect(result).toBe('ok');
    expect((fakeClient as { $transaction: ReturnType<typeof vi.fn> }).$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      { maxWait: 5000, timeout: 10000 }
    );
    expect(order).toEqual(['tx:start', 'tx:commit', 'afterCommit']);
  });
});
