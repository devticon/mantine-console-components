import type { TableProps, TableTrProps } from '@mantine/core';
import { Box, Checkbox, Table as MantineTable, Text } from '@mantine/core';
import { differenceBy, unionBy, xorBy } from 'lodash-es';
import type { Dispatch, ReactElement, ReactNode, SetStateAction } from 'react';
import { Children, isValidElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { Props as TableColumnProps } from './TableColumn.js';
import { TablePagination } from './TablePagination.js';
import { TableTd } from './TableTd.js';
import { TableTh } from './TableTh.js';
import { TableWrapper } from './TableWrapper.js';
import type { BaseFilters, BaseItem } from './utils.js';

type Child<T extends BaseItem> = ReactElement<TableColumnProps<T>> | false | null | undefined;

type TableRowProps = Omit<TableTrProps, 'key'> & { [K in `data-${string}`]?: string | number | boolean };

type Props<T extends BaseItem, F extends BaseFilters> = Omit<TableProps, 'data'> & {
  children: Child<T> | Child<T>[] | (Child<T> | Child<T>[])[];
  data: T[];
  loading?: boolean;
  pagination?: { count: number; type?: 'default' | 'optimized' };
  ns?: string;
  filters?: F;
  handleFiltersChange?: (filters: Partial<F>, debounce?: boolean) => void;
  selection?: { selectedRows: T[]; setSelectedRows: Dispatch<SetStateAction<T[]>> };
  withBorder?: boolean;
  additionalRows?: ReactNode;
  getRowProps?: (row: T) => TableRowProps;
};

export const Table = <T extends BaseItem, F extends BaseFilters>({
  children,
  data,
  loading,
  pagination,
  ns,
  filters,
  handleFiltersChange,
  selection,
  withBorder,
  additionalRows,
  getRowProps,
  ...props
}: Props<T, F>) => {
  const { t } = useTranslation('mantine-console-components');
  const allItemsChecked = data.every(item => selection?.selectedRows.find(i => i.id === item.id));
  const someItemsChecked = data.some(item => selection?.selectedRows.find(i => i.id === item.id));

  const handleToggleAll = () => {
    if (allItemsChecked) {
      selection?.setSelectedRows(current => differenceBy(current, data, 'id'));
    } else {
      selection?.setSelectedRows(current => unionBy(current, data, 'id'));
    }
  };

  const handleToggleRow = (item: T) => {
    selection?.setSelectedRows(current => xorBy(current, [item], 'id'));
  };

  return (
    <Box>
      <TableWrapper loading={loading} withBorder={withBorder}>
        <MantineTable
          w="100%"
          verticalSpacing="md"
          horizontalSpacing="md"
          {...props}
          highlightOnHover={props.highlightOnHover && data.length > 0}
        >
          <MantineTable.Thead>
            <MantineTable.Tr>
              {selection && data.length > 0 && (
                <MantineTable.Th w={52}>
                  <Checkbox
                    aria-label={t('Table.selectAllRows')}
                    indeterminate={someItemsChecked && !allItemsChecked}
                    checked={allItemsChecked}
                    onChange={handleToggleAll}
                  />
                </MantineTable.Th>
              )}
              {Children.map(children, child =>
                isValidElement(child) ? (
                  <TableTh
                    filters={filters}
                    handleFiltersChange={handleFiltersChange}
                    ns={ns}
                    {...(child.props as any)}
                  />
                ) : null,
              )}
            </MantineTable.Tr>
          </MantineTable.Thead>

          <MantineTable.Tbody>
            {data.length > 0 ? (
              data.map((item, index) => (
                <MantineTable.Tr key={item.id} {...getRowProps?.(item)}>
                  {selection && (
                    <MantineTable.Td>
                      <Checkbox
                        aria-label={t('Table.selectRow')}
                        checked={selection.selectedRows.some(r => r.id === item.id)}
                        onChange={() => handleToggleRow(item)}
                      />
                    </MantineTable.Td>
                  )}
                  {Children.map(children, child =>
                    isValidElement(child) ? <TableTd item={item} index={index} {...(child.props as any)} /> : null,
                  )}
                </MantineTable.Tr>
              ))
            ) : (
              <MantineTable.Tr>
                <MantineTable.Td colSpan={Children.count(children)}>
                  <Text>{t('Table.empty')}</Text>
                </MantineTable.Td>
              </MantineTable.Tr>
            )}
            {additionalRows}
          </MantineTable.Tbody>
        </MantineTable>
      </TableWrapper>

      {pagination && filters && handleFiltersChange && (
        <TablePagination
          mt="sm"
          ns={ns}
          pagination={pagination}
          filters={filters}
          handleFiltersChange={handleFiltersChange}
        />
      )}
    </Box>
  );
};
