import { MantineProvider } from '@mantine/core';
import { act, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { useMemo } from 'react';
import { createMemoryRouter, RouterProvider, useSearchParams } from 'react-router';
import { vi } from 'vitest';
import { useTableFilters } from '../lib/components/Table/useTableFilters.js';

export type Filters = { q: string; status: string | null; page: number; perPage: number };

export const defaultFilters: Filters = { q: '', status: null, page: 1, perPage: 25 };

export function parseFilters(searchParams: URLSearchParams): Filters {
  return {
    q: searchParams.get('q') ?? '',
    status: searchParams.get('status'),
    page: Number(searchParams.get('page') ?? 1),
    perPage: Number(searchParams.get('perPage') ?? 25),
  };
}

type Hold = { match: (url: URL) => boolean; promise: Promise<void> };

export function mountTableFilters({
  entry = '/orders',
  renderUi,
}: { entry?: string; renderUi?: (hook: ReturnType<typeof useTableFilters<Filters>>) => ReactNode } = {}) {
  const holds: Hold[] = [];
  const loads: string[] = [];
  const result = {} as { current: ReturnType<typeof useTableFilters<Filters>> };

  const hold = (match: (url: URL) => boolean) => {
    let release!: () => void;
    const promise = new Promise<void>(resolve => (release = resolve));
    holds.push({ match, promise });
    return release;
  };

  const loader = async ({ request }: { request: Request }) => {
    const url = new URL(request.url);
    loads.push(`${url.pathname}${url.search}`);
    await Promise.all(holds.filter(h => h.match(url)).map(h => h.promise));
    return null;
  };

  function Orders() {
    const [searchParams] = useSearchParams();
    const initialFilters = useMemo(() => parseFilters(searchParams), [searchParams]);
    const hook = useTableFilters<Filters>({ initialFilters, defaultFilters });
    result.current = hook;
    return <div data-testid="orders">{renderUi ? renderUi(hook) : hook.filters.q}</div>;
  }

  const router = createMemoryRouter(
    [
      { path: '/orders', element: <Orders />, loader, HydrateFallback: () => null },
      { path: '/other', element: <div data-testid="other">other</div>, loader },
    ],
    { initialEntries: [entry] },
  );

  const view = render(
    <MantineProvider>
      <RouterProvider router={router} />
    </MantineProvider>,
  );

  const ready = async () => {
    await screen.findByTestId('orders');
    vi.useFakeTimers();
  };

  const advance = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
  const run = (fn: () => void | Promise<void>) => act(async () => void (await fn()));
  const url = () => {
    const { pathname, search } = router.state.location;
    return `${pathname}${search}`;
  };

  return { router, result, loads, hold, ready, advance, run, url, view };
}
