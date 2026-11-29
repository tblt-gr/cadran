import { describe, expect, it, vi } from 'vitest';
import { fetchAllPages, PartialList } from './fetchAllPages';

const page = (items: number[], total: number) => ({ items, total });

describe('fetchAllPages', () => {
  it('reads two pages in order', async () => {
    const fetchPage = vi.fn(async (number: number) => page(number === 1 ? [1, 2] : [3], 3));

    await expect(fetchAllPages(fetchPage, { maxPages: 5 })).resolves.toEqual([1, 2, 3]);
    expect(fetchPage.mock.calls).toEqual([[1], [2]]);
  });

  it('stops on an exact total, an empty list included', async () => {
    const full = vi.fn(async () => page([1, 2], 2));
    const empty = vi.fn(async () => page([], 0));

    await expect(fetchAllPages(full, { maxPages: 5 })).resolves.toEqual([1, 2]);
    await expect(fetchAllPages(empty, { maxPages: 5 })).resolves.toEqual([]);
    expect(full).toHaveBeenCalledTimes(1);
    expect(empty).toHaveBeenCalledTimes(1);
  });

  it('refuses an empty page below the total', async () => {
    const fetchPage = vi.fn(async (number: number) => page(number === 1 ? [1] : [], 3));

    await expect(fetchAllPages(fetchPage, { maxPages: 5 })).rejects.toBeInstanceOf(PartialList);
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });

  it('refuses a list longer than the page limit', async () => {
    const fetchPage = vi.fn(async () => page([1], 100));

    await expect(fetchAllPages(fetchPage, { maxPages: 3 })).rejects.toBeInstanceOf(PartialList);
    expect(fetchPage).toHaveBeenCalledTimes(3);
  });

  it('propagates an abort', async () => {
    const aborted = new DOMException('aborted', 'AbortError');

    await expect(fetchAllPages(() => Promise.reject(aborted), { maxPages: 3 })).rejects.toBe(
      aborted,
    );
  });
});
