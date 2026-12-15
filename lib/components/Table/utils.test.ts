import { describe, expect, it } from 'vitest';
import type { BaseFilters } from './utils.js';
import { applyFiltersChange as apply } from './utils.js';

const applyFiltersChange = (current: BaseFilters, partial: BaseFilters, ns?: string) => apply(current, partial, ns);

describe('applyFiltersChange', () => {
  it('z ns resetuje tylko stronę tej tabeli', () => {
    const current = { ordersPage: 3, ordersPerPage: 25, status: null, invoicesPage: 2 };

    expect(applyFiltersChange(current, { status: 'paid' }, 'orders')).toEqual({
      ordersPage: 1,
      ordersPerPage: 25,
      status: 'paid',
      invoicesPage: 2,
    });
  });

  it('zmiana sortowania nie resetuje strony', () => {
    const current = { page: 3, orderBy: 'name', orderDir: 'ASC' };

    expect(applyFiltersChange(current, { orderBy: 'date', orderDir: 'DESC' })).toEqual({
      page: 3,
      orderBy: 'date',
      orderDir: 'DESC',
    });
  });

  it('nie dodaje klucza strony, gdy filtry go nie mają', () => {
    expect(applyFiltersChange({ status: null }, { status: 'paid' })).toEqual({ status: 'paid' });
  });

  it('puste wartości (null, pusty tekst, pusta tablica) są równoważne', () => {
    expect(applyFiltersChange({ page: 3, q: '', tags: [] }, { q: null, tags: [] })).toMatchObject({ page: 3 });
  });
});
