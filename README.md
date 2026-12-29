# TasteShift

TasteShift to aplikacja o jedzeniu, która pomaga planować posiłki, wspierać zdrowe nawyki i śledzić postępy.

## Co oferuje

- Liczenie kalorii i makroskładników.
- Pomoc w układaniu planu posiłków.
- Przepisy, które użytkownicy mogą udostępniać publicznie albo zachować jako prywatne.
- Własne przepisy, kategorie i zdjęcia zapisywane lokalnie w przeglądarce.
- Propozycje zdrowszych zamienników produktów i dań.
- Podpowiedzi, co warto zjeść przed treningiem i po nim.
- Chat do rozmów i uzyskiwania pomocy związanej z jedzeniem.
- Śledzenie masy ciała i obserwowanie efektów.

## Czat AI Orzeszka (OpenRouter)

Czat domyślnie używa działającego wcześniej backendu `https://orzeszek-backend.vercel.app/api/chat`. Jeśli backend TasteShift zostanie wdrożony na osobnym URL Vercel, można wskazać go przed załadowaniem `ai.js`:

```html
<script>
  window.TASTESHIFT_AI_ENDPOINT = "https://twoja-aplikacja.vercel.app/api/chat";
</script>
<script src="ai.js"></script>
```

Zamiast tego, po wdrożeniu całego repozytorium na Vercel można użyć endpointu samego serwisu, ustawiając w frontendzie:

```javascript
window.TASTESHIFT_AI_ENDPOINT = "/api/chat";
```

Backend czatu znajduje się w `api/chat.js`. Klucz API jest używany wyłącznie po stronie serwera — nie dodawaj go do plików frontendu ani repozytorium.

1. Zaimportuj repozytorium do Vercel i wdroż projekt wraz z `api/chat.js`.
2. W ustawieniach projektu Vercel dodaj zmienną środowiskową `OPENROUTER_API_KEY` z kluczem z panelu OpenRouter.
3. Czat domyślnie używa routera darmowych modeli OpenRouter (`openrouter/free`), więc nie wymaga doładowania kredytów. Darmowe modele mogą mieć limity dostępności i szybkości.
4. Opcjonalnie ustaw `APP_ORIGIN` na pełny adres wdrożonej aplikacji, np. `https://twoja-aplikacja.vercel.app`.
5. Ponownie wdroż projekt i przetestuj czat.

Historia czatu i licznik limitu są przechowywane w `sessionStorage` przeglądarki. Historia pozostaje dostępna po odświeżeniu tej samej karty; limit 50 wiadomości resetuje się po odświeżeniu strony.

Obecne wdrożenie wyłącznie na GitHub Pages nie uruchamia folderu `api/`. Dlatego frontend musi wskazywać zewnętrzny endpoint backendu albo cała aplikacja musi być wdrożona na Vercel.

## Dla kogo

Dla osób, które chcą lepiej planować jedzenie, poznawać przepisy lub wspierać swoje cele związane ze zdrowiem i aktywnością fizyczną.

## Jaki problem rozwiązuje

TasteShift łączy planowanie posiłków, informacje o wartościach odżywczych, przepisy i śledzenie postępów w jednym miejscu, ułatwiając codzienne decyzje dotyczące jedzenia.
