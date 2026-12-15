import { describe, expect, it } from 'vitest';
import { mountDeclarative, mountTableFilters } from '../../../test/harness.js';

const q = (value: string) => ({ q: value });

describe('useTableFilters', () => {
  describe('reset strony', () => {
    it('zmiana pola filtra resetuje stronę na 1', async () => {
      const t = mountTableFilters({ entry: '/orders?page=3' });
      await t.ready();

      await t.run(() => t.result.current.handleFiltersChange({ status: 'paid' }));

      expect(t.result.current.filters).toMatchObject({ status: 'paid', page: 1 });
      expect(t.url()).toBe('/orders?status=paid&page=1&perPage=25');
    });

    it('zmiana filtra z opóźnieniem (tekst) resetuje stronę od razu w UI i w URL po opóźnieniu', async () => {
      const t = mountTableFilters({ entry: '/orders?page=3' });
      await t.ready();

      await t.run(() => t.result.current.handleFiltersChange(q('abc'), true));
      expect(t.result.current.filters.page).toBe(1);

      await t.advance(1000);
      expect(t.url()).toBe('/orders?q=abc&page=1&perPage=25');
    });

    it('usunięcie wartości (chip) resetuje stronę', async () => {
      const t = mountTableFilters({ entry: '/orders?status=paid&page=4' });
      await t.ready();

      await t.run(() => t.result.current.handleFiltersChange({ status: null }));

      expect(t.result.current.filters).toMatchObject({ status: null, page: 1 });
    });

    it('zapis całego panelu z niezmienioną stroną resetuje stronę, gdy zmieniło się kryterium', async () => {
      const t = mountTableFilters({ entry: '/orders?page=3' });
      await t.ready();

      await t.run(() => t.result.current.handleFiltersChange({ ...t.result.current.filters, status: 'paid' }));

      expect(t.result.current.filters).toMatchObject({ status: 'paid', page: 1 });
    });

    it('zmiana samej strony nie resetuje strony', async () => {
      const t = mountTableFilters({ entry: '/orders?status=paid&page=2' });
      await t.ready();

      await t.run(() => t.result.current.handleFiltersChange({ page: 5 }));

      expect(t.result.current.filters).toMatchObject({ status: 'paid', page: 5 });
      expect(t.url()).toBe('/orders?status=paid&page=5&perPage=25');
    });

    it('zmiana samej liczby wierszy nie resetuje strony', async () => {
      const t = mountTableFilters({ entry: '/orders?page=3' });
      await t.ready();

      await t.run(() => t.result.current.handleFiltersChange({ perPage: 50 }));

      expect(t.result.current.filters).toMatchObject({ page: 3, perPage: 50 });
    });

    it('ustawienie tej samej wartości kryterium nie resetuje strony', async () => {
      const t = mountTableFilters({ entry: '/orders?status=paid&page=3' });
      await t.ready();

      await t.run(() => t.result.current.handleFiltersChange({ status: 'paid' }));

      expect(t.result.current.filters.page).toBe(3);
    });

    it('jawna zmiana strony razem z kryterium ma pierwszeństwo', async () => {
      const t = mountTableFilters({ entry: '/orders?page=3' });
      await t.ready();

      await t.run(() => t.result.current.handleFiltersChange({ status: 'paid', page: 2 }));

      expect(t.result.current.filters).toMatchObject({ status: 'paid', page: 2 });
    });
  });

  describe('synchronizacja z URL', () => {
    it('Wstecz i Dalej przywracają filtry w UI zgodnie z URL', async () => {
      const t = mountTableFilters();
      await t.ready();

      await t.run(() => t.result.current.handleFiltersChange({ status: 'paid' }));
      expect(t.result.current.filters.status).toBe('paid');

      await t.run(() => t.router.navigate(-1));
      expect(t.url()).toBe('/orders');
      expect(t.result.current.filters.status).toBeNull();

      await t.run(() => t.router.navigate(1));
      expect(t.url()).toBe('/orders?status=paid&page=1&perPage=25');
      expect(t.result.current.filters.status).toBe('paid');
    });

    it('zewnętrzna nawigacja na tę samą listę z innym filtrem ustawia filtry z URL', async () => {
      const t = mountTableFilters();
      await t.ready();

      await t.run(() => t.router.navigate('/orders?status=open'));

      expect(t.result.current.filters.status).toBe('open');
    });

    it('własny zapis URL nie nadpisuje tekstu wpisanego w trakcie opóźnienia', async () => {
      const t = mountTableFilters();
      await t.ready();

      await t.run(() => t.result.current.handleFiltersChange(q('a'), true));
      await t.advance(1000);
      await t.run(() => t.result.current.handleFiltersChange(q('ab'), true));
      expect(t.result.current.filters.q).toBe('ab');

      await t.advance(1000);
      expect(t.result.current.filters.q).toBe('ab');
      expect(t.url()).toBe('/orders?q=ab&page=1&perPage=25');
    });

    it('zmiana bez skutku w URL nie uruchamia nawigacji ani loadera', async () => {
      const t = mountTableFilters({ entry: '/orders?page=1&perPage=25' });
      await t.ready();
      const loadsBefore = t.loads.length;

      await t.run(() => t.result.current.handleFiltersChange({ status: null }));
      await t.run(() => t.result.current.handleFiltersReset());

      expect(t.loads).toHaveLength(loadsBefore);
    });

    it('wolny loader: odpowiedź dla starszej frazy nie nadpisuje nowszej', async () => {
      const t = mountTableFilters();
      await t.ready();
      const release = t.hold(url => url.searchParams.get('q') === 'a');

      await t.run(() => t.result.current.handleFiltersChange(q('a'), true));
      await t.advance(1000);
      expect(t.url()).toBe('/orders');

      await t.run(() => t.result.current.handleFiltersChange(q('ab'), true));
      await t.run(release);
      expect(t.url()).toBe('/orders?q=a&page=1&perPage=25');
      expect(t.result.current.filters.q).toBe('ab');

      await t.advance(1000);
      expect(t.url()).toBe('/orders?q=ab&page=1&perPage=25');
      expect(t.result.current.filters.q).toBe('ab');
    });

    it('wolny loader: nowszy zapis przerywa starszy i URL kończy na nowszej frazie', async () => {
      const t = mountTableFilters();
      await t.ready();
      const release = t.hold(url => url.searchParams.get('q') === 'a');

      await t.run(() => t.result.current.handleFiltersChange(q('a'), true));
      await t.advance(1000);
      await t.run(() => t.result.current.handleFiltersChange(q('ab'), true));
      await t.advance(1000);
      await t.run(release);

      expect(t.url()).toBe('/orders?q=ab&page=1&perPage=25');
      expect(t.result.current.filters.q).toBe('ab');
    });
  });

  describe('opóźniony zapis', () => {
    it('zapisuje URL dopiero po upływie sekundy', async () => {
      const t = mountTableFilters();
      await t.ready();

      await t.run(() => t.result.current.handleFiltersChange(q('abc'), true));
      await t.advance(999);
      expect(t.url()).toBe('/orders');

      await t.advance(1);
      expect(t.url()).toBe('/orders?q=abc&page=1&perPage=25');
    });

    it('kolejna zmiana restartuje odliczanie', async () => {
      const t = mountTableFilters();
      await t.ready();

      await t.run(() => t.result.current.handleFiltersChange(q('a'), true));
      await t.advance(600);
      await t.run(() => t.result.current.handleFiltersChange(q('ab'), true));
      await t.advance(600);
      expect(t.url()).toBe('/orders');

      await t.advance(400);
      expect(t.url()).toBe('/orders?q=ab&page=1&perPage=25');
    });

    it('kolejne zmiany w jednym cyklu nie gubią się nawzajem', async () => {
      const t = mountTableFilters();
      await t.ready();

      await t.run(() => {
        t.result.current.handleFiltersChange(q('abc'), true);
        t.result.current.handleFiltersChange({ status: 'paid' }, true);
      });
      await t.advance(1000);

      expect(t.url()).toBe('/orders?q=abc&status=paid&page=1&perPage=25');
    });

    it('odmontowanie anuluje zapis', async () => {
      const t = mountTableFilters();
      await t.ready();

      await t.run(() => t.result.current.handleFiltersChange(q('abc'), true));
      await t.run(() => t.router.navigate('/other'));
      await t.advance(1000);

      expect(t.url()).toBe('/other');
    });

    it('nawigacja z zewnątrz anuluje zapis', async () => {
      const t = mountTableFilters();
      await t.ready();

      await t.run(() => t.result.current.handleFiltersChange(q('abc'), true));
      await t.run(() => t.router.navigate('/orders?status=open'));
      await t.advance(1000);

      expect(t.url()).toBe('/orders?status=open');
      expect(t.result.current.filters).toMatchObject({ q: '', status: 'open' });
    });

    it('wyjście z listy z wolnym loaderem celu nie jest przechwytywane przez zapis po sekundzie', async () => {
      const t = mountTableFilters();
      await t.ready();
      const release = t.hold(url => url.pathname === '/other');

      await t.run(() => t.result.current.handleFiltersChange(q('abc'), true));
      await t.run(() => void t.router.navigate('/other'));
      await t.advance(1000);
      await t.run(release);

      expect(t.url()).toBe('/other');
    });

    it('natychmiastowa zmiana anuluje zapis i zachowuje wpisany tekst', async () => {
      const t = mountTableFilters();
      await t.ready();

      await t.run(() => t.result.current.handleFiltersChange(q('abc'), true));
      await t.run(() => t.result.current.handleFiltersChange({ status: 'paid' }));
      expect(t.url()).toBe('/orders?q=abc&status=paid&page=1&perPage=25');

      await t.advance(1000);
      expect(t.url()).toBe('/orders?q=abc&status=paid&page=1&perPage=25');
      expect(t.result.current.filters).toMatchObject({ q: 'abc', status: 'paid' });
    });

    it('reset anuluje zapis', async () => {
      const t = mountTableFilters({ entry: '/orders?status=paid' });
      await t.ready();

      await t.run(() => t.result.current.handleFiltersChange(q('abc'), true));
      await t.run(() => t.result.current.handleFiltersReset());
      expect(t.url()).toBe('/orders?page=1&perPage=25');

      await t.advance(1000);
      expect(t.url()).toBe('/orders?page=1&perPage=25');
      expect(t.result.current.filters).toEqual({ q: '', status: null, page: 1, perPage: 25 });
    });
  });
});

describe('useTableFilters z ns', () => {
  const nsFilters = { status: null, ordersPage: 1, ordersPerPage: 25, ordersOrderBy: null, ordersOrderDir: null };
  const parseNs = (sp: URLSearchParams) => ({
    status: sp.get('status'),
    ordersPage: Number(sp.get('ordersPage') ?? 1),
    ordersPerPage: Number(sp.get('ordersPerPage') ?? 25),
    ordersOrderBy: sp.get('ordersOrderBy'),
    ordersOrderDir: sp.get('ordersOrderDir'),
  });
  const mountNs = (entry: string) =>
    mountTableFilters({ entry, ns: 'orders', parse: parseNs as never, defaults: nsFilters as never });
  const current = (t: ReturnType<typeof mountNs>) => t.result.current.filters as unknown as typeof nsFilters;

  it('zmiana kryterium resetuje klucz strony tej tabeli i zostawia liczbę wierszy oraz sortowanie', async () => {
    const t = mountNs('/orders?ordersPage=3&ordersPerPage=50&ordersOrderBy=name&ordersOrderDir=DESC');
    await t.ready();

    await t.run(() => t.result.current.handleFiltersChange({ status: 'paid' }));

    expect(current(t)).toEqual({
      status: 'paid',
      ordersPage: 1,
      ordersPerPage: 50,
      ordersOrderBy: 'name',
      ordersOrderDir: 'DESC',
    });
    expect(current(t)).not.toHaveProperty('page');
  });

  it('zmiana strony, liczby wierszy i sortowania nie resetuje strony', async () => {
    const t = mountNs('/orders?ordersPage=3');
    await t.ready();

    await t.run(() => t.result.current.handleFiltersChange({ ordersPerPage: 100 } as never));
    await t.run(() => t.result.current.handleFiltersChange({ ordersOrderBy: 'date', ordersOrderDir: 'ASC' } as never));
    expect(current(t)).toMatchObject({ ordersPage: 3, ordersPerPage: 100, ordersOrderBy: 'date' });

    await t.run(() => t.result.current.handleFiltersChange({ ordersPage: 4 } as never));
    expect(current(t).ordersPage).toBe(4);
  });
});

describe('useTableFilters: nawigacja w toku i zmiana trasy', () => {
  it('basename: wolny loader własnego zapisu nie gubi nowszej frazy', async () => {
    const t = mountTableFilters({ entry: '/admin/orders', basename: '/admin' });
    await t.ready();
    const release = t.hold(url => url.searchParams.get('q') === 'a');

    await t.run(() => t.result.current.handleFiltersChange(q('a'), true));
    await t.advance(1000);
    await t.run(() => t.result.current.handleFiltersChange(q('ab'), true));
    await t.run(release);
    expect(t.result.current.filters.q).toBe('ab');

    await t.advance(1000);
    expect(t.url()).toBe('/admin/orders?q=ab&page=1&perPage=25');
    expect(t.result.current.filters.q).toBe('ab');
  });

  it('basename: wyjście z listy z wolnym loaderem celu nie jest przechwytywane przez zapis', async () => {
    const t = mountTableFilters({ entry: '/admin/orders', basename: '/admin' });
    await t.ready();
    const release = t.hold(url => url.pathname === '/admin/other');

    await t.run(() => t.result.current.handleFiltersChange(q('abc'), true));
    await t.run(() => void t.router.navigate('/other'));
    await t.advance(1000);
    await t.run(release);

    expect(t.url()).toBe('/admin/other');
  });

  it('ta sama trasa z innym parametrem i tym samym search: zapis przepada, filtry z URL', async () => {
    const t = mountTableFilters({ entry: '/customers/1/orders' });
    await t.ready();

    await t.run(() => t.result.current.handleFiltersChange(q('abc'), true));
    await t.run(() => t.router.navigate('/customers/2/orders'));
    await t.advance(1000);

    expect(t.url()).toBe('/customers/2/orders');
    expect(t.result.current.filters.q).toBe('');
  });

  describe.each([
    ['szybki loader', undefined],
    ['powrót bez rewalidacji', ({ nextUrl }: { nextUrl: URL }) => nextUrl.search !== ''],
  ])('powrót na bieżący URL w trakcie wolnego własnego zapisu (%s)', (_name, shouldRevalidate) => {
    it('anuluje zapis i odtwarza kontrolki z URL, a stary loader niczego nie zmienia', async () => {
      const t = mountTableFilters({ shouldRevalidate });
      await t.ready();
      const release = t.hold(url => url.searchParams.get('status') === 'paid');

      await t.run(() => t.result.current.handleFiltersChange({ status: 'paid' }));
      await t.run(() => t.result.current.handleFiltersChange(q('abc'), true));
      await t.run(() => t.router.navigate('/orders'));

      expect(t.router.state.navigation.state).toBe('idle');
      expect(t.url()).toBe('/orders');
      expect(t.result.current.filters).toMatchObject({ q: '', status: null });

      const key = t.router.state.location.key;
      await t.run(release);
      await t.advance(1000);

      expect(t.router.state.location.key).toBe(key);
      expect(t.url()).toBe('/orders');
      expect(t.result.current.filters).toMatchObject({ q: '', status: null });
    });
  });

  it('edycja rozpoczęta po anulowaniu przez nawigację w toku nie jest nadpisywana po jej zakończeniu', async () => {
    const t = mountTableFilters();
    await t.ready();
    const releasePaid = t.hold(url => url.searchParams.get('status') === 'paid');
    const releaseBack = t.hold(url => url.pathname === '/orders' && url.search === '');

    await t.run(() => t.result.current.handleFiltersChange({ status: 'paid' }));
    await t.run(() => t.result.current.handleFiltersChange(q('abc'), true));
    await t.run(() => void t.router.navigate('/orders'));
    await t.run(() => t.result.current.handleFiltersChange(q('x'), true));
    await t.run(releaseBack);
    await t.run(releasePaid);

    expect(t.result.current.filters.q).toBe('x');

    await t.advance(1000);
    expect(t.url()).toContain('q=x');
    expect(t.result.current.filters.q).toBe('x');
  });

  it('odświeżenie danych pod tym samym adresem nie gubi szkicu ani zapisu', async () => {
    const t = mountTableFilters();
    await t.ready();

    await t.run(() => t.result.current.handleFiltersChange(q('abc'), true));
    await t.run(() => t.router.revalidate());
    expect(t.result.current.filters.q).toBe('abc');

    await t.advance(1000);
    expect(t.url()).toBe('/orders?q=abc&page=1&perPage=25');
    expect(t.result.current.filters.q).toBe('abc');
  });

  it('nawigacja na ten sam URL bez własnego zapisu nie anuluje zapisu', async () => {
    const t = mountTableFilters();
    await t.ready();

    await t.run(() => t.result.current.handleFiltersChange(q('abc'), true));
    await t.run(() => t.router.navigate('/orders'));
    await t.advance(1000);

    expect(t.url()).toBe('/orders?q=abc&page=1&perPage=25');
    expect(t.result.current.filters.q).toBe('abc');
  });
});

describe.each(['memory', 'browser'] as const)('useTableFilters w routerze bez danych (%s)', kind => {
  it('nie rzuca i zapisuje filtry w URL z resetem strony', async () => {
    const t = mountDeclarative({ kind, entry: '/orders?page=3' });
    expect(t.result.current.filters.page).toBe(3);

    await t.run(() => t.result.current.handleFiltersChange({ status: 'paid' }));

    expect(t.result.current.filters).toMatchObject({ status: 'paid', page: 1 });
    expect(t.url()).toBe('/orders?status=paid&page=1&perPage=25');
  });

  it('zapis z opóźnieniem trafia do URL po sekundzie, a odmontowanie go anuluje', async () => {
    const t = mountDeclarative({ kind });

    await t.run(() => t.result.current.handleFiltersChange(q('abc'), true));
    await t.advance(999);
    expect(t.url()).toBe('/orders');
    await t.advance(1);
    expect(t.url()).toBe('/orders?q=abc&page=1&perPage=25');

    await t.run(() => t.result.current.handleFiltersChange(q('abcd'), true));
    await t.run(() => t.navigate.current('/other'));
    await t.advance(1000);
    expect(t.url()).toBe('/other');
  });

  it('Wstecz i nawigacja z zewnątrz synchronizują filtry i anulują zapis', async () => {
    const t = mountDeclarative({ kind });

    await t.run(() => t.result.current.handleFiltersChange({ status: 'paid' }));
    await t.goBack();
    expect(t.url()).toBe('/orders');
    expect(t.result.current.filters.status).toBeNull();

    await t.run(() => t.result.current.handleFiltersChange(q('abc'), true));
    await t.run(() => t.navigate.current('/orders?status=open'));
    await t.advance(1000);
    expect(t.url()).toBe('/orders?status=open');
    expect(t.result.current.filters).toMatchObject({ q: '', status: 'open' });
  });

  it('zmiana trasy tego samego komponentu przy tym samym search anuluje zapis i ustawia filtry z URL', async () => {
    const t = mountDeclarative({ kind, entry: '/customers/1/orders' });

    await t.run(() => t.result.current.handleFiltersChange(q('abc'), true));
    await t.run(() => t.navigate.current('/customers/2/orders'));
    await t.advance(1000);

    expect(t.url()).toBe('/customers/2/orders');
    expect(t.result.current.filters.q).toBe('');
  });
});
