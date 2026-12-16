import { useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Navigation, RouterState } from 'react-router';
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
  const { pathname } = useLocation();
  const search = searchParams.toString();
  const [filters, setFilters] = useState(initialFilters);

  const filtersRef = useRef(filters);
  const initialFiltersRef = useRef(initialFilters);
  const defaultFiltersRef = useRef(defaultFilters);
  const setSearchParamsRef = useRef(setSearchParams);
  const searchRef = useRef(search);
  const seenSearchRef = useRef(search);
  const seenPathnameRef = useRef(pathname);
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

  // Nawigacja z zewnątrz w toku (wyjście z listy, link, powrót na bieżący URL), której nie wolno przejąć zapisem.
  // Własny zapis i rewalidacja bieżącego URL bez własnego zapisu nie przeszkadzają. Pathname nawigacji i lokalizacji
  // routera mają ten sam układ względem basename.
  const isExternalNavigation = useCallback(({ navigation, location }: RouterState) => {
    if (navigation.state === 'idle' || !navigation.location) {
      return false;
    }

    const isSameList = navigation.location.pathname === location.pathname;
    const targetSearch = normalizeSearch(navigation.location.search);
    const isOwnWrite = isSameList && targetSearch === writtenSearchRef.current;
    const isRevalidation =
      isSameList && targetSearch === normalizeSearch(location.search) && writtenSearchRef.current === null;

    return !isOwnWrite && !isRevalidation;
  }, []);

  const stopOnNavigation = useCallback(
    (state: RouterState) => {
      const written = writtenSearchRef.current;

      // nawigacja skończona pod innym adresem niż cel własnego zapisu, także po szybkim powrocie na poprzedni URL
      const isWriteDropped =
        state.navigation.state === 'idle' && written !== null && normalizeSearch(state.location.search) !== written;

      if (isWriteDropped || isExternalNavigation(state)) {
        cancelPendingWrite();
      }
    },
    [cancelPendingWrite, isExternalNavigation],
  );

  // useNavigation rzuca poza routerem danych (MemoryRouter, BrowserRouter), a kontekst nawigacji dodano dopiero w 8.4 -
  // stan nawigacji czytamy więc wprost z routera (UNSAFE_DataRouterContext istnieje w całym ^8.0.0)
  const router = useContext(UNSAFE_DataRouterContext)?.router;
  const subscribe = useCallback(
    (onChange: () => void) =>
      router
        ? router.subscribe(state => {
            stopOnNavigation(state);
            onChange();
          })
        : noSubscribe(),
    [router, stopOnNavigation],
  );
  const navigation = useSyncExternalStore(
    subscribe,
    () => router?.state.navigation ?? IDLE_NAVIGATION,
    getIdleNavigation,
  );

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

  // Jedno miejsce rozstrzygania po zakończeniu nawigacji. Filtry wracają z zatwierdzonego URL, gdy URL lub trasa
  // zmieniły się nie przez ten hook albo gdy własny zapis nie został zatwierdzony (przerwany nawigacją z zewnątrz,
  // także powrotną na ten sam URL). Zapis zatwierdzony zostawia nowszy tekst, jego timer i fokus.
  useEffect(() => {
    if (pathname !== seenPathnameRef.current || search !== seenSearchRef.current) {
      const isOwnWrite = pathname === seenPathnameRef.current && search === writtenSearchRef.current;
      seenPathnameRef.current = pathname;
      seenSearchRef.current = search;

      if (!isOwnWrite) {
        cancelPendingWrite();
        writtenSearchRef.current = null;
        replaceFilters(initialFiltersRef.current);
      }
    }

    // router mógł już zakończyć nawigację, a renderowany URL jeszcze jej nie dogonił
    const isSettled =
      navigation.state === 'idle' && (!router || normalizeSearch(router.state.location.search) === search);

    if (isSettled) {
      const written = writtenSearchRef.current;
      writtenSearchRef.current = null;

      if (written !== null && written !== search) {
        replaceFilters(initialFiltersRef.current);
      }
    }
  }, [pathname, search, navigation.state, router, cancelPendingWrite, replaceFilters]);

  // edycja po anulowaniu przez nawigację z zewnątrz przejmuje decyzję o filtrach - po jej końcu nie wracamy do URL
  const adoptEdit = useCallback(() => {
    if (router && isExternalNavigation(router.state)) {
      writtenSearchRef.current = null;
    }
  }, [router, isExternalNavigation]);

  const handleFiltersChange = useCallback(
    (partialFilters: Partial<F>, debounce = false) => {
      adoptEdit();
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
    [ns, adoptEdit, replaceFilters, cancelPendingWrite, writeSearchParams],
  );

  const handleFiltersReset = useCallback(() => {
    adoptEdit();
    cancelPendingWrite();
    replaceFilters(defaultFiltersRef.current);
    writeSearchParams(defaultFiltersRef.current);
  }, [adoptEdit, cancelPendingWrite, replaceFilters, writeSearchParams]);

  return {
    filters,
    handleFiltersChange,
    handleFiltersReset,
    searchParams,
  };
}
