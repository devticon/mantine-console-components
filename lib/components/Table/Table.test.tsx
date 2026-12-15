import { MantineProvider } from '@mantine/core';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { defaultFilters, mountTableFilters } from '../../../test/harness.js';
import { Table } from './Table.js';
import { TableColumn } from './TableColumn.js';
import { TableFilter } from './TableFilter.js';
import { TableFilters } from './TableFilters.js';

type Row = { id: number; name: string; status: string };
const rows: Row[] = [
  { id: 1, name: 'Alfa', status: 'paid' },
  { id: 2, name: 'Beta', status: 'open' },
];

const bodyRows = () => screen.getAllByRole('row').slice(1);

function renderTable(props: Partial<React.ComponentProps<typeof Table<Row, any>>> = {}) {
  return render(
    <MantineProvider>
      <Table<Row, any> data={rows} {...props}>
        <TableColumn<Row> dataKey="name" title="Nazwa" />
        <TableColumn<Row> dataKey="status" title="Status" />
      </Table>
    </MantineProvider>,
  );
}

describe('Table', () => {
  describe('bez getRowProps', () => {
    it('renderuje wiersze wyłącznie z atrybutami Mantine', () => {
      renderTable();

      expect(bodyRows()).toHaveLength(2);
      bodyRows().forEach(row => {
        expect(row.getAttributeNames().filter(name => !['class', 'data-with-row-border'].includes(name))).toEqual([]);
      });
      expect(within(bodyRows()[0]).getByText('Alfa')).toBeTruthy();
    });

    it('pusta tabela pokazuje komunikat bez wywoływania getRowProps', () => {
      const getRowProps = vi.fn();
      renderTable({ data: [], getRowProps });

      expect(screen.getByText('Table.empty')).toBeTruthy();
      expect(getRowProps).not.toHaveBeenCalled();
    });
  });

  describe('getRowProps', () => {
    it('ustawia data-testid i data-<encja>-<klucz> na każdym wierszu', () => {
      renderTable({
        getRowProps: row => ({
          'data-testid': `row-${row.id}`,
          'data-invoice-id': row.id,
          'data-invoice-status': row.status,
        }),
      });

      expect(bodyRows().map(row => row.getAttribute('data-testid'))).toEqual(['row-1', 'row-2']);
      expect(bodyRows().map(row => row.getAttribute('data-invoice-id'))).toEqual(['1', '2']);
      expect(bodyRows().map(row => row.getAttribute('data-invoice-status'))).toEqual(['paid', 'open']);
    });

    it('współgra z selection, highlightOnHover, additionalRows i własnymi propsami wiersza', () => {
      const onRowClick = vi.fn();
      const setSelectedRows = vi.fn();
      renderTable({
        highlightOnHover: true,
        selection: { selectedRows: [rows[0]], setSelectedRows },
        additionalRows: (
          <tr data-testid="additional">
            <td>suma</td>
          </tr>
        ),
        getRowProps: row => ({
          'data-testid': `row-${row.id}`,
          'data-invoice-id': row.id,
          style: { cursor: 'pointer' },
          onClick: () => onRowClick(row.id),
        }),
      });

      expect(screen.getAllByRole('checkbox')).toHaveLength(3);
      expect(screen.getByTestId('row-1').style.cursor).toBe('pointer');
      expect(screen.getByTestId('row-1').getAttribute('data-hover')).toBe('true');
      expect(screen.getByTestId('additional').hasAttribute('data-invoice-id')).toBe(false);
      expect(within(screen.getByTestId('row-1')).getByRole('checkbox')).toHaveProperty('checked', true);

      fireEvent.click(within(screen.getByTestId('row-2')).getByText('Beta'));
      expect(onRowClick).toHaveBeenCalledWith(2);

      fireEvent.click(within(screen.getByTestId('row-2')).getByRole('checkbox'));
      expect(setSelectedRows).toHaveBeenCalledTimes(1);
    });

    it('nie zmienia zawartości komórek', () => {
      renderTable({ getRowProps: row => ({ 'data-testid': `row-${row.id}` }) });

      expect(within(screen.getByTestId('row-2')).getByText('Beta')).toBeTruthy();
    });
  });

  it('działa w routerze bez filtrów (sortowanie i paginacja pominięte)', () => {
    render(
      <MemoryRouter>
        <MantineProvider>
          <Table<Row, any> data={rows}>
            <TableColumn<Row> dataKey="name" title="Nazwa" />
          </Table>
        </MantineProvider>
      </MemoryRouter>,
    );

    expect(bodyRows()).toHaveLength(2);
  });
});

describe('Table z useTableFilters', () => {
  const ui = (hook: Parameters<NonNullable<Parameters<typeof mountTableFilters>[0]>['renderUi'] & {}>[0]) => (
    <>
      <TableFilters<typeof defaultFilters>
        filters={hook.filters}
        defaultFilters={defaultFilters}
        handleFiltersChange={hook.handleFiltersChange}
        handleFiltersReset={hook.handleFiltersReset}
      >
        <TableFilter<typeof defaultFilters> name="q" type="text" alwaysOn aria-label="fraza" />
      </TableFilters>
      <Table<Row, typeof defaultFilters>
        data={rows}
        pagination={{ count: 100 }}
        filters={hook.filters}
        handleFiltersChange={hook.handleFiltersChange}
      >
        <TableColumn<Row> dataKey="name" title="Nazwa" />
      </Table>
    </>
  );

  const activePage = () =>
    screen.getAllByRole('button').find(b => b.getAttribute('data-active') === 'true')?.textContent;

  const type = (input: HTMLElement, value: string) =>
    act(async () => void fireEvent.change(input, { target: { value } }));

  it('pisanie podczas opóźnienia zachowuje fokus i znaki także po zapisie do URL', async () => {
    const t = mountTableFilters({ renderUi: ui });
    await t.ready();
    const input = screen.getByLabelText('fraza') as HTMLInputElement;
    act(() => input.focus());

    await type(input, 'ab');
    await t.advance(1000);
    expect(t.url()).toBe('/orders?q=ab&page=1&perPage=25');

    await type(input, 'abcd');

    expect(screen.getByLabelText('fraza')).toBe(input);
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('abcd');

    await t.advance(1000);
    expect(t.url()).toBe('/orders?q=abcd&page=1&perPage=25');
    expect(input.value).toBe('abcd');
    expect(document.activeElement).toBe(input);
  });

  it('wpisanie frazy wraca na pierwszą stronę, zmiana strony nie', async () => {
    const t = mountTableFilters({ entry: '/orders?page=3', renderUi: ui });
    await t.ready();
    expect(activePage()).toBe('3');

    await t.run(() => void fireEvent.click(screen.getByRole('button', { name: '4' })));
    expect(activePage()).toBe('4');
    expect(t.url()).toBe('/orders?page=4&perPage=25');

    await type(screen.getByLabelText('fraza'), 'x');
    expect(activePage()).toBe('1');
  });

  it('zmiana liczby wierszy w paginacji nie resetuje strony', async () => {
    const t = mountTableFilters({ entry: '/orders?page=3', renderUi: ui });
    await t.ready();

    await t.run(
      () => void fireEvent.click(screen.getAllByDisplayValue('25').find(el => el.getAttribute('type') !== 'hidden')!),
    );
    await t.run(() => void fireEvent.click(screen.getByRole('option', { name: '50', hidden: true })));

    expect(t.result.current.filters).toMatchObject({ page: 3, perPage: 50 });
    expect(t.url()).toBe('/orders?page=3&perPage=50');
  });

  it('wolny loader: wpisywanie zachowuje fokus i znaki, a Wstecz/Dalej synchronizuje pole z URL', async () => {
    const t = mountTableFilters({ renderUi: ui });
    await t.ready();
    const release = t.hold(url => url.searchParams.get('q') === 'a');
    const input = screen.getByLabelText('fraza') as HTMLInputElement;
    act(() => input.focus());

    await type(input, 'a');
    await t.advance(1000);
    await type(input, 'ab');
    await t.run(release);
    await t.advance(1000);

    expect(t.url()).toBe('/orders?q=ab&page=1&perPage=25');
    expect(screen.getByLabelText('fraza')).toBe(input);
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('ab');

    const field = () => (screen.getByLabelText('fraza') as HTMLInputElement).value;

    await t.run(() => t.router.navigate(-1));
    expect(t.url()).toBe('/orders?q=a&page=1&perPage=25');
    expect(field()).toBe('a');

    await t.run(() => t.router.navigate(-1));
    expect(t.url()).toBe('/orders');
    expect(field()).toBe('');

    await t.run(() => t.router.navigate(2));
    expect(t.url()).toBe('/orders?q=ab&page=1&perPage=25');
    expect(field()).toBe('ab');
  });
});
