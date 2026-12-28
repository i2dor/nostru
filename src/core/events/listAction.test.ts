import { describe, it, expect, vi } from 'vitest';
import { runListAction } from './listAction';
import { ListNotFoundError, UncertainRelaysError } from './lists';

function makeOpts(overrides: Partial<Parameters<typeof runListAction>[0]> = {}) {
  return {
    publish: vi.fn().mockResolvedValue(undefined),
    confirm: vi.fn().mockResolvedValue(true),
    revert: vi.fn(),
    onError: vi.fn(),
    ...overrides,
  };
}

describe('[2d-01] runListAction, success', () => {
  it('[2d-01] calls publish(false) once, no confirm, no revert', async () => {
    const opts = makeOpts();
    await runListAction(opts);
    expect(opts.publish).toHaveBeenCalledOnce();
    expect(opts.publish).toHaveBeenCalledWith(false);
    expect(opts.confirm).not.toHaveBeenCalled();
    expect(opts.revert).not.toHaveBeenCalled();
    expect(opts.onError).not.toHaveBeenCalled();
  });
});

describe('[2d-02] runListAction, not_found + confirm', () => {
  it('[2d-02] calls confirm then publish(true) once', async () => {
    const err = new ListNotFoundError(3, 2, 5);
    const opts = makeOpts({
      publish: vi.fn()
        .mockRejectedValueOnce(err)
        .mockResolvedValueOnce(undefined),
    });
    await runListAction(opts);
    expect(opts.confirm).toHaveBeenCalledOnce();
    expect(opts.confirm).toHaveBeenCalledWith(err);
    expect(opts.publish).toHaveBeenCalledTimes(2);
    expect(opts.publish).toHaveBeenNthCalledWith(2, true);
    expect(opts.revert).not.toHaveBeenCalled();
    expect(opts.onError).not.toHaveBeenCalled();
  });
});

describe('[2d-03] runListAction, cancel', () => {
  it('[2d-03] reverts once, no error, no second publish', async () => {
    const err = new ListNotFoundError(3, 2, 5);
    const opts = makeOpts({
      publish: vi.fn().mockRejectedValueOnce(err),
      confirm: vi.fn().mockResolvedValue(false),
    });
    await runListAction(opts);
    expect(opts.revert).toHaveBeenCalledOnce();
    expect(opts.onError).not.toHaveBeenCalled();
    expect(opts.publish).toHaveBeenCalledOnce();
  });
});

describe('[2d-04] runListAction, publish(true) fails', () => {
  it('[2d-04] reverts and calls onError', async () => {
    const notFoundErr = new ListNotFoundError(3, 2, 5);
    const publishErr = new Error('relay refused');
    const opts = makeOpts({
      publish: vi.fn()
        .mockRejectedValueOnce(notFoundErr)
        .mockRejectedValueOnce(publishErr),
    });
    await runListAction(opts);
    expect(opts.revert).toHaveBeenCalledOnce();
    expect(opts.onError).toHaveBeenCalledOnce();
    expect(opts.onError).toHaveBeenCalledWith('relay refused');
  });
});

describe('[2d-05] runListAction, uncertain relays', () => {
  it('[2d-05] reverts and reports message with real numbers', async () => {
    const opts = makeOpts({
      publish: vi.fn().mockRejectedValueOnce(new UncertainRelaysError(2, 7)),
    });
    await runListAction(opts);
    expect(opts.revert).toHaveBeenCalledOnce();
    expect(opts.onError).toHaveBeenCalledOnce();
    const onError = opts.onError as ReturnType<typeof vi.fn>;
    const msg = onError.mock.calls[0][0] as string;
    expect(msg).toContain('2');
    expect(msg).toContain('7');
    expect(opts.confirm).not.toHaveBeenCalled();
  });
});
