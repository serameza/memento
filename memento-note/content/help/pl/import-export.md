# Import, eksport i inne aplikacje

Przenieś tu swoje dawne notatki i zabierz wszystko, kiedy tylko zechcesz.

<p>
  <img src="../../../public/help/settings-data.webp" width="720" alt="Ustawienia danych" title="Ustawienia → Dane.">
</p>

## Import

W sekcji **Ustawienia → Dane** kliknij **Wybierz pliki**:

| Skąd     | Plik                                        |
| -------- | ------------------------------------------- |
| Evernote | `.enex`                                     |
| Notion   | Eksport `.zip` w formacie Markdown          |
| Inne     | Pliki `.md` (Obsidian, Bear i wiele innych) |

Notatniki, etykiety, daty i obrazy zostają zachowane. Notatki są dodawane do tych, które już masz.

Aby zaimportować arkusz kalkulacyjny, otwórz notatnik, a potem **… → Importuj CSV**.

## Zapisz stronę internetową z przeglądarki

**Memento Web Clipper** to rozszerzenie do Chrome. Zapisuje artykuł lub zaznaczony przez Ciebie fragment w wybranym notatniku.

Aby je zainstalować:

1. Weź folder `memento-note/extension` z kodu projektu.
2. W Chrome otwórz `chrome://extensions` i włącz **Tryb dewelopera**.
3. Kliknij **Załaduj rozpakowane** i wybierz ten folder.

Aby zapisać stronę:

1. Zaloguj się do Memento w tej samej przeglądarce.
2. Otwórz stronę i kliknij ikonę Memento. Z boku otworzy się panel.
3. Za pierwszym razem kliknij koło zębate i podaj adres swojego Memento.
4. Wybierz notatnik, a potem **Zapisz tę stronę**, **Zapisz zaznaczenie** lub **Zapisz tylko link**.
5. Przeczytaj tytuł i tekst, a potem kliknij **Zapisz w Memento**.

W notatce zostaje link do oryginalnej strony.

## Eksport

- **Eksportuj wszystko:** jeden plik zip z Twoimi notatkami w formacie Markdown, ich załącznikami i Twoimi burzami mózgów.
- **Eksportuj do JSON:** kopia techniczna, którą Memento może ponownie wczytać za pomocą **Importuj kopię zapasową JSON**.
- **Jedna notatka:** menu **…** notatki, a potem **Eksportuj jako Markdown** lub **Eksportuj jako PDF**.
- **Jeden notatnik jako tabela:** menu **…** notatnika, a potem **Eksportuj CSV**.

## Konserwacja

- **Przelicz indeks:** gdy wyszukiwanie według sensu pomija niektóre notatki.
- **Wyczyść uszkodzone powiązania:** usuwa etykiety i linki, które wskazują na usunięte notatki.
- **Usuń wszystkie notatki:** kasuje wszystko na zawsze. Najpierw zrób eksport.

## Google Calendar i Readwise

W sekcji **Ustawienia → Integracje**.

<p>
  <img src="../../../public/help/settings-integrations.webp" width="720" alt="Ustawienia integracji">
</p>

- **Google Calendar:** pokazuje wydarzenia dnia; **+ Notatka** przygotowuje dla każdego z nich notatkę ze spotkania. Administrator musi najpierw dać Memento dostęp do Google: zobacz [Administracja](./administration.md).
- **Readwise:** wklej swój token dostępu. Każda książka staje się notatką z jej wyróżnieniami, w notatniku _Readwise_. **Synchronizuj teraz** pobiera nowe.
