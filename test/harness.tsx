import { MantineProvider } from '@mantine/core';
import { act, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { useMemo } from 'react';
import type { NavigateFunction, ShouldRevalidateFunction } from 'react-router';
import {
  BrowserRouter,
  createMemoryRouter,
  MemoryRouter,
  Route,
  RouterProvider,
  Routes,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router';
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

type Hook = ReturnType<typeof useTableFilters<Filters>>;

export function mountTableFilters({
  entry = '/orders',
  basename,
  ns,
  shouldRevalidate,
  parse = parseFilters,
  defaults = defaultFilters,
  renderUi,
}: {
  entry?: string;
  basename?: string;
  ns?: string;
  shouldRevalidate?: ShouldRevalidateFunction;
  parse?: (searchParams: URLSearchParams) => Filters;
  defaults?: Filters;
  renderUi?: (hook: Hook) => ReactNode;
} = {}) {
  const holds: Hold[] = [];
  const loads: string[] = [];
  const result = {} as { current: Hook };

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
    const initialFilters = useMemo(() => parse(searchParams), [searchParams]);
    const hook = useTableFilters<Filters>({ initialFilters, defaultFilters: defaults, ns });
    result.current = hook;
    return <div data-testid="orders">{renderUi ? renderUi(hook) : hook.filters.q}</div>;
  }

  const router = createMemoryRouter(
    [
      { path: '/orders', element: <Orders />, loader, shouldRevalidate, HydrateFallback: () => null },
      { path: '/customers/:id/orders', element: <Orders />, loader, HydrateFallback: () => null },
      { path: '/other', element: <div data-testid="other">other</div>, loader },
    ],
    { initialEntries: [entry], basename },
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

export function mountDeclarative({ kind, entry = '/orders' }: { kind: 'memory' | 'browser'; entry?: string }) {
  const result = {} as { current: ReturnType<typeof useTableFilters<Filters>> };
  const navigate = {} as { current: NavigateFunction };

  function Orders() {
    const [searchParams] = useSearchParams();
    const initialFilters = useMemo(() => parseFilters(searchParams), [searchParams]);
    result.current = useTableFilters<Filters>({ initialFilters, defaultFilters });
    return <div data-testid="orders">{result.current.filters.q}</div>;
  }

  function Probe() {
    navigate.current = useNavigate();
    const { pathname, search } = useLocation();
    return <div data-testid="url">{`${pathname}${search}`}</div>;
  }

  const Router = kind === 'memory' ? MemoryRouter : BrowserRouter;
  if (kind === 'browser') {
    window.history.replaceState(null, '', entry);
  }

  render(
    <MantineProvider>
      <Router {...(kind === 'memory' ? { initialEntries: [entry] } : {})}>
        <Probe />
        <Routes>
          <Route path="/orders" element={<Orders />} />
          <Route path="/customers/:id/orders" element={<Orders />} />
          <Route path="/other" element={<div data-testid="other" />} />
        </Routes>
      </Router>
    </MantineProvider>,
  );
  vi.useFakeTimers();

  const advance = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
  const run = (fn: () => void) => act(async () => void fn());
  const url = () => screen.getByTestId('url').textContent;
  // history.back() w jsdom kończy się asynchronicznie na zegarze z chwili wywołania, więc tu zegar jest prawdziwy
  const goBack = async () => {
    vi.useRealTimers();
    await act(async () => {
      navigate.current(-1);
      await new Promise(resolve => setTimeout(resolve, 20));
    });
    vi.useFakeTimers();
  };

  return { result, navigate, advance, run, url, goBack };
}
