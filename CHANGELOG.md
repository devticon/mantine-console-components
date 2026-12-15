# Changelog

## 7.4.0

### `useTableFilters`

- Zmiana kryteriów (pole filtra, zapis panelu, usunięcie wartości, np. chipa) wraca na stronę 1. Zmiana samej strony, liczby wierszy lub sortowania strony nie resetuje, tak samo jak ustawienie tej samej wartości. Jawna zmiana strony razem z kryterium ma pierwszeństwo.
- Nowy opcjonalny parametr `ns`: dla tabeli z przestrzenią nazw (`ordersPage`, `ordersPerPage`, ...) reset dotyczy klucza strony tej tabeli. Bez `ns` hook resetuje klucz `page`, o ile występuje w filtrach; nie dodaje go, gdy go nie ma.
- Wstecz/Dalej i nawigacja z zewnątrz na tę samą listę ustawiają filtry w UI na podstawie `initialFilters`, więc `initialFilters` musi odzwierciedlać aktualny URL (np. z loadera). Własny zapis do URL nie nadpisuje tekstu wpisywanego w trakcie opóźnienia, także przy wolnym loaderze i nowszej frazie, a fokus i znaki w polu zostają.
- Opóźniony zapis URL (1 s) jest anulowany przy odmontowaniu, nawigacji z zewnątrz, natychmiastowej zmianie i resecie. Zapis zawsze używa najnowszych filtrów, więc wcześniejszy timer nie nadpisuje już URL po zastosowaniu lub wyczyszczeniu filtra.
- Ta sama trasa z innym parametrem (np. `/customers/1/orders` -> `/customers/2/orders`) i przerwanie wolnego własnego zapisu nawigacją na bieżący URL też ustawiają filtry z URL i anulują zaległy zapis.
- W routerze danych (`createBrowserRouter`, tryb framework, także z `basename`) hook dodatkowo anuluje zapis, gdy trwa nawigacja z listy do innej strony, np. z wolnym loaderem. Stan nawigacji czyta z `UNSAFE_DataRouterContext`, więc działa na całym zakresie peera `react-router@^8.0.0`. W `MemoryRouter` i `BrowserRouter` działa tak jak dotąd (bez tej ochrony) i nie rzuca.
- Sygnatura i zwracane wartości bez zmian poza opcjonalnym `ns`; `handleFiltersChange` i `handleFiltersReset` mają teraz stabilną tożsamość.

### `TablePagination`

- Zmiana liczby wierszy zmienia już tylko `perPage` i nie resetuje strony (wcześniej wysyłała też `page: 1`). Po zwiększeniu liczby wierszy numer strony może przekroczyć liczbę stron, a wtedy tabela pokaże pusty wynik, dopóki użytkownik nie zmieni strony lub kryteriów. Kto chce dawnego zachowania, zeruje stronę we własnym `handleFiltersChange`.

### `Table`

- Nowy opcjonalny prop `getRowProps(row)`: zwrócone właściwości trafiają na `<tr>` wiersza, m.in. `data-testid` i `data-<encja>-<klucz>`. Bez propa wiersze renderują się jak dotąd.

### Testy

- Dodane testy hooka i komponentu (vitest, jsdom, Testing Library): `npm test`, `npm run typecheck:test`. Pliki testowe nie trafiają do paczki.
