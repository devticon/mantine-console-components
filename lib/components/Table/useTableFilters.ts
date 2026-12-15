import { useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Navigation } from 'react-router';
import { UNSAFE_DataRouterContext, useLocation, useSearchParams } from 'react-router';
import { mapObjectToSearchParams } from '../../utils/search-params.js';
import type { BaseFilters } from './utils.js';
import { applyFiltersChange } from './utils.js';

const DEBOUNCE_MS = 1000;
const IDLE_NAVIGATION: Pick<Navigation, 'state' | 'location'> = { state: 'idle', location: undefined };
const noSubscribe = () => () => {};
const getIdleNavigation = () => IDLE_NAVIGATION;
const normalizeSearch = (search: string) => new URLSearchParams(search).toString();

type Params<F extends BaseFilters> = {
  // musi odzwierciedlać aktualny URL (np. z loadera) - z niego UI wraca po Wstecz/Dalej
  initialFilters: F;
  defaultFilters: F;
  ns?: string;
};

export function useTableFilters<F extends BaseFilters>({ initialFilters, defaultFilters, ns }: Params<F>) {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  // useNavigation rzuca poza routerem danych (MemoryRouter, BrowserRouter), a kontekst nawigacji dodano dopiero w 8.4 -
  // stan nawigacji czytamy więc wprost z routera (UNSAFE_DataRouterContext istnieje w całym ^8.0.0)
  const router = useContext(UNSAFE_DataRouterContext)?.router;
  const subscribe = useCallback(
    (onChange: () => void) => (router ? router.subscribe(onChange) : noSubscribe()),
    [router],
  );
  const navigation = useSyncExternalStore(
    subscribe,
    () => router?.state.navigation ?? IDLE_NAVIGATION,
    getIdleNavigation,
  );
  const [filters, setFilters] = useState(initialFilters);
  const search = searchParams.toString();
  const pathname = location.pathname;

  const filtersRef = useRef(filters);
  const initialFiltersRef = useRef(initialFilters);
  const defaultFiltersRef = useRef(defaultFilters);
  const setSearchParamsRef = useRef(setSearchParams);
  const searchRef = useRef(search);
  const seenSearchRef = useRef(search);
  const seenPathnameRef = useRef(pathname);
  const resyncRef = useRef(false);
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

  // URL lub trasa zmieniły się nie przez ten hook (Wstecz/Dalej, link) - UI bierze filtry z URL, a zaległy zapis przepada.
  // Zapis własny (writtenSearchRef) zostaje, żeby odpowiedź starszej frazy nie nadpisała nowszej.
  useEffect(() => {
    if (pathname !== seenPathnameRef.current || search !== seenSearchRef.current) {
      const isOwnWrite = pathname === seenPathnameRef.current && search === writtenSearchRef.current;
      seenPathnameRef.current = pathname;
      seenSearchRef.current = search;

      if (!isOwnWrite) {
        cancelPendingWrite();
        writtenSearchRef.current = null;
        resyncRef.current = false;
        replaceFilters(initialFiltersRef.current);
      }
    }

    // router mógł już zakończyć nawigację, a renderowany URL jeszcze jej nie dogonił
    const isSettled =
      navigation.state === 'idle' && (!router || normalizeSearch(router.state.location.search) === search);

    if (isSettled) {
      writtenSearchRef.current = null;

      if (resyncRef.current) {
        resyncRef.current = false;
        replaceFilters(initialFiltersRef.current);
      }
    }
  }, [pathname, search, navigation.state, router, cancelPendingWrite, replaceFilters]);

  // Nawigacja z zewnątrz w toku (wyjście z listy, link, przerwanie wolnego własnego zapisu) nie może zostać przejęta
  // przez zapis, a po jej zakończeniu UI wraca do URL. Rewalidacja bieżącego URL bez własnego zapisu nie przeszkadza.
  const target = navigation.state === 'idle' ? undefined : navigation.location;
  const targetPathname = target?.pathname;
  const targetSearch = target ? normalizeSearch(target.search) : undefined;

  useEffect(() => {
    if (targetPathname === undefined || targetSearch === undefined) {
      return;
    }

    // pathname nawigacji zawiera basename, a useLocation go nie ma - porównujemy z lokalizacją routera
    const isSameList = targetPathname === (router?.state.location.pathname ?? pathname);
    const isOwnWrite = isSameList && targetSearch === writtenSearchRef.current;
    const isRevalidation = isSameList && targetSearch === search && writtenSearchRef.current === null;

    if (!isOwnWrite && !isRevalidation) {
      cancelPendingWrite();
      writtenSearchRef.current = null;
      resyncRef.current = true;
    }
  }, [targetPathname, targetSearch, pathname, search, router, cancelPendingWrite]);

  const handleFiltersChange = useCallback(
    (partialFilters: Partial<F>, debounce = false) => {
      const next = applyFiltersChange(filtersRef.current, partialFilters, ns);
      replaceFilters(next);
      cancelPendingWrite();
      resyncRef.current = false;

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
    resyncRef.current = false;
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
