# Administracja

Dla osoby, która zainstalowała Memento: konta, AI, e-mail.

Pierwsze utworzone konto jest kontem administratora. Kliknij swój inicjał na dole paska bocznego, a potem **Panel administratora**.

<p>
  <img src="../../../public/help/admin.webp" width="720" alt="Panel administratora">
</p>

## Konta

**Użytkownicy** to lista kont. **Dodaj użytkownika** tworzy nowe konto.

<p>
  <img src="../../../public/help/admin-users.webp" width="720" alt="Strona Użytkownicy">
</p>

W każdym wierszu są trzy przyciski: do nadania nowego hasła, do nadania uprawnień administratora i do usunięcia konta. Usunięcie konta usuwa też jego notatki.

## Zamknij rejestrację

W sekcji **Ustawienia** wyłącz **Zezwól na publiczną rejestrację**. Od tej chwili tylko administrator może dodawać osoby.

<p>
  <img src="../../../public/help/admin-settings.webp" width="720" alt="Ustawienia administratora">
</p>

## Wybierz AI

W sekcji **Ustawienia → Konfiguracja AI** wybierz dostawcę, klucz i model dla każdego zastosowania:

- **Etykiety:** etykiety, tytuły i drobne zadania.
- **Embeddingi:** wyszukiwanie według sensu i Memory Echo.
- **Czat:** asystent i agenci.
- **Slajdy:** prezentacje.

Aby wszystko zostało na Twoim komputerze, wybierz _Ollama_ lub _LM Studio_. Kolejne kroki są opisane w pliku README projektu, w części _Add AI_.

Jeśli później zmienisz model embeddingów, każda osoba musi kliknąć **Przelicz indeks** w sekcji **Ustawienia → Dane**. Gdy nowy model ma inny rozmiar, Memento najpierw pokaże Ci przycisk **Migruj i przeindeksuj**: kliknij go.

- **Zapasowy dostawca (opcjonalnie):** drugi dostawca, używany automatycznie, gdy pierwszy zawiedzie.
- **Otwórz panel testowania AI:** wysyła krótkie zapytanie do każdego dostawcy i pokazuje jego odpowiedź.

**Zarządzanie AI** włącza lub wyłącza funkcje dla wszystkich.

## Wyszukiwanie w sieci

W sekcji **Ustawienia → Narzędzia Agenta** wybierz, czego agenci i asystent używają do wyszukiwania w sieci: Twojego własnego serwera SearXNG, Brave Search czy obu. Klucz Jina jest opcjonalny: zwiększa liczbę stron, które agenci mogą przeczytać.

## Logowanie przez Google i Google Calendar

1. W konsoli Google Cloud utwórz klienta OAuth typu „Aplikacja internetowa”. Dla kalendarza włącz też Google Calendar API.
2. Podaj w nim następujące adresy przekierowania, poprzedzone adresem Twojego Memento: `/api/auth/callback/google` i `/api/integrations/calendar/callback`.
3. Wpisz jego identyfikator i tajny klucz do pliku `.env`, w `AUTH_GOOGLE_ID` i `AUTH_GOOGLE_SECRET`, a potem uruchom Memento ponownie.

Na stronie logowania pojawi się wtedy **Kontynuuj z Google**, a użytkownicy będą mogli połączyć Google Calendar w sekcji **Ustawienia → Integracje**.

## Śledź koszty

**Wydatki na AI** obejmują każde wywołanie modelu i jego cenę, miesiąc po miesiącu. Treść notatek nigdy nie jest tam zapisywana. Gdy cena modelu nie jest znana, wpisz ją w tabeli.

<p>
  <img src="../../../public/help/admin-ai-spend.webp" width="720" alt="Strona Wydatki na AI">
</p>

## E-mail

W sekcji **Ustawienia → Konfiguracja e-mail** możesz użyć Resend lub serwera SMTP. Bez tego Memento działa, ale nie może wysłać e-mailem wyników agenta ani linku do zresetowania hasła. Gdy ktoś zapomni hasła, nadaj mu nowe na stronie **Użytkownicy**.

## Opublikowane strony

**Opublikowane strony** to lista stron, które użytkownicy udostępnili publicznie na Twoim serwerze. Możesz tam wycofać stronę z sieci. Strony zgłoszone przez czytelników są na liście oznaczone.

## Aktualizacja, kopia zapasowa, przywracanie

Te czynności wykonuje się z wiersza poleceń. Zobacz plik README projektu.
