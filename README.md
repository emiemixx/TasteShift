# TasteShift

TasteShift to aplikacja o jedzeniu, która pomaga planować posiłki, wspierać zdrowe nawyki i śledzić postępy.

## Co oferuje

- Liczenie kalorii i makroskładników.
- Pomoc w układaniu planu posiłków.
- Przepisy, które użytkownicy mogą udostępniać publicznie albo zachować jako prywatne.
- Propozycje zdrowszych zamienników produktów i dań.
- Podpowiedzi, co warto zjeść przed treningiem i po nim.
- Chat do rozmów i uzyskiwania pomocy związanej z jedzeniem.
- Śledzenie masy ciała i obserwowanie efektów.

## Czat AI Orzeszka (OpenRouter)

Backend czatu znajduje się w `api/chat.js` i korzysta z endpointu zgodnego z OpenAI w OpenRouterze. Klucz API jest używany wyłącznie po stronie serwera — nie dodawaj go do plików frontendu ani repozytorium.

1. Zaimportuj repozytorium do Vercel i wdroż je jako projekt Vercel. Aplikacja jest statyczna, a `api/chat.js` zostanie udostępniony jako `/api/chat`.
2. W ustawieniach projektu Vercel dodaj zmienną środowiskową `OPENROUTER_API_KEY` z kluczem z panelu OpenRouter.
3. Opcjonalnie ustaw `OPENROUTER_MODEL` (domyślnie `openai/gpt-4o-mini`).
4. Opcjonalnie ustaw `APP_ORIGIN` na pełny adres wdrożonej aplikacji (np. `https://twoja-aplikacja.vercel.app`). Gdy ta zmienna jest ustawiona, backend dopuszcza żądania z tego źródła.
5. Ponownie wdroż projekt po dodaniu zmiennych i przetestuj czat.

Obecne wdrożenie wyłącznie na GitHub Pages nie uruchomi funkcji `/api/chat`; aplikację należy wdrożyć na Vercel razem z backendem albo skonfigurować własny hosting obsługujący funkcje serverless. Wiadomości z czatu są przesyłane do OpenRoutera w celu wygenerowania odpowiedzi. Nie wysyłaj w czacie danych wrażliwych.

## Dla kogo

Dla osób, które chcą lepiej planować jedzenie, poznawać przepisy lub wspierać swoje cele związane ze zdrowiem i aktywnością fizyczną.

## Jaki problem rozwiązuje

TasteShift łączy planowanie posiłków, informacje o wartościach odżywczych, przepisy i śledzenie postępów w jednym miejscu, ułatwiając codzienne decyzje dotyczące jedzenia.
