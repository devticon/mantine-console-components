import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { IDLE_NAVIGATION, UNSAFE_DataRouterNavigationContext, useLocation, useSearchParams } from 'react-router';
import { mapObjectToSearchParams } from '../../utils/search-params.js';
import type { BaseFilters } from './utils.js';
import { applyFiltersChange } from './utils.js';

const DEBOUNCE_MS = 1000;

type Params<F extends BaseFilters> = {
  // musi odzwierciedlać aktualny URL (np. z loadera) - z niego UI wraca po Wstecz/Dalej
  initialFilters: F;
  defaultFilters: F;
  ns?: string;
};

export function useTableFilters<F extends BaseFilters>({ initialFilters, defaultFilters, ns }: Params<F>) {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  // useNavigation rzuca poza routerem danych (MemoryRouter, BrowserRouter) - tam nawigacja jest zawsze bezczynna
  const navigation = useContext(UNSAFE_DataRouterNavigationContext)?.navigation ?? IDLE_NAVIGATION;
  const [filters, setFilters] = useState(initialFilters);
  const search = searchParams.toString();

  const filtersRef = useRef(filters);
  const initialFiltersRef = useRef(initialFilters);
  const defaultFiltersRef = useRef(defaultFilters);
  const setSearchParamsRef = useRef(setSearchParams);
  const searchRef = useRef(search);
  const seenSearchRef = useRef(search);
  const writtenSearchRef = useRef<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    initialFiltersRef.current = initialFilters;
    defaultFiltersRef.current = defaultFilters;
    setSearchParamsRef.current = setSearchParams;
    searchRef.current = search;
  });

  const cancelPendingWrite = useCallback(() => {
    clearTimeout(timerRef.current);
    timerRef.current = undefined;
  }, []);

  const writeSearchParams = useCallback((next: F) => {
    const params = mapObjectToSearchParams(next);
    const target = params.toString();

    if (target !== (writtenSearchRef.current ?? searchRef.current)) {
      writtenSearchRef.current = target;
      setSearchParamsRef.current(params);
    }
  }, []);

  const replaceFilters = useCallback((next: F) => {
    filtersRef.current = next;
    setFilters(next);
  }, []);

  useEffect(() => cancelPendingWrite, [cancelPendingWrite]);

  // URL zmieniony nie przez ten hook (Wstecz/Dalej, link) - UI bierze filtry z URL, a zaległy zapis przepada.
  // Zapis własny (writtenSearchRef) zostaje, żeby odpowiedź starszej frazy nie nadpisała nowszej.
  useEffect(() => {
    if (search !== seenSearchRef.current) {
      seenSearchRef.current = search;

      if (search !== writtenSearchRef.current) {
        cancelPendingWrite();
        replaceFilters(initialFiltersRef.current);
      }
    }

    if (navigation.state === 'idle') {
      writtenSearchRef.current = null;
    }
  }, [search, navigation.state, cancelPendingWrite, replaceFilters]);

  // Nawigacja z zewnątrz w toku (np. wyjście z listy do strony z wolnym loaderem) nie może zostać przejęta przez zapis.
  const target = navigation.state === 'idle' ? null : navigation.location;
  const targetPathname = target?.pathname;
  const targetSearch = target ? new URLSearchParams(target.search).toString() : null;

  useEffect(() => {
    if (targetPathname === undefined || targetSearch === null) {
      return;
    }

    const isSameList = targetPathname === location.pathname;

    if (!isSameList || (targetSearch !== search && targetSearch !== writtenSearchRef.current)) {
      cancelPendingWrite();
      writtenSearchRef.current = null;
    }
  }, [targetPathname, targetSearch, location.pathname, search, cancelPendingWrite]);

  const handleFiltersChange = useCallback(
    (partialFilters: Partial<F>, debounce = false) => {
      const next = applyFiltersChange(filtersRef.current, partialFilters, ns);
      replaceFilters(next);
      cancelPendingWrite();

      if (debounce) {
        timerRef.current = setTimeout(() => {
          timerRef.current = undefined;
          writeSearchParams(filtersRef.current);
        }, DEBOUNCE_MS);
      } else {
        writeSearchParams(next);
      }
    },
    [ns, replaceFilters, cancelPendingWrite, writeSearchParams],
  );

  const handleFiltersReset = useCallback(() => {
    cancelPendingWrite();
    replaceFilters(defaultFiltersRef.current);
    writeSearchParams(defaultFiltersRef.current);
  }, [cancelPendingWrite, replaceFilters, writeSearchParams]);

  return {
    filters,
    handleFiltersChange,
    handleFiltersReset,
    searchParams,
  };
}
