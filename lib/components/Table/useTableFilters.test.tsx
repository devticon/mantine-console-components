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
});
