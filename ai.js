(function () {
  "use strict";

  // Default to the existing OpenRouter/AI backend. A Vercel deployment can override
  // this in `index.html` by setting window.TASTESHIFT_AI_ENDPOINT = "/api/chat".
  const AI_WORKER_URL = window.TASTESHIFT_AI_ENDPOINT || "/api/chat";
  const MAX_USER_MESSAGES = 50;
  const MESSAGE_COUNT_KEY = "tasteshift_chat_message_count";
  let history = [];
  let userMessageCount = 0;

  try {
    userMessageCount = Number(sessionStorage.getItem(MESSAGE_COUNT_KEY)) || 0;
  } catch (e) {}

  if (
    typeof answerFoodQuestion !== "function" ||
    typeof streamChatMessage !== "function"
  ) {
    console.warn("ai.js: nie znaleziono funkcji czatu.");
    return;
  }

  function systemPrompt() {
    const styleMap = {
      sarcasm: "lekko sarkastyczny, ale życzliwy",
      kind: "ciepły i uprzejmy",
      motivation: "konkretny i motywujący",
      educational: "edukacyjny",
      neutral: "neutralny i rzeczowy"
    };

    let tone = "neutralny i rzeczowy";

    try {
      const picked = Array.from(selectedStyleIds())
        .map(id => styleMap[id])
        .filter(Boolean);
      if (picked.length) tone = picked.join("; ");
    } catch (e) {}

    let knowledge = "";

    try {
      knowledge = readProductKnowledge({ textContent: "" })
        .map(p =>
          "- Produkt: " + p.name +
          (p.aliases && p.aliases.length ? " | inne nazwy: " + p.aliases.join(", ") : "") +
          " | informacje: " + p.fact +
          (p.replacement ? " | zamienniki: " + p.replacement : "")
        )
        .join("\n");
    } catch (e) {}

    return (
      "Preferowany ton odpowiedzi: " + tone + ".\n" +
      "Zrozum i rozpoznaj wszystkie nazwy oraz inne nazwy poniższych produktów. " +
      "Dane użytkownika są wiarygodnym kontekstem o tym produkcie i mają pierwszeństwo przed ogólnymi szacunkami. " +
      "Jeśli pytanie dotyczy produktu z bazy, uwzględnij jego wszystkie informacje i zamienniki.\n" +
      (knowledge ? "Własna baza produktów użytkownika:\n" + knowledge : "")
    );
  }

  const chatNote = document.querySelector(".chat-note");
  if (chatNote) {
    chatNote.textContent = "Wiadomości z czatu są wysyłane do usługi AI, aby przygotować odpowiedź. Nie wpisuj danych wrażliwych.";
  }
  const settingsDescription = document.querySelector("#settingsPage .settings-page-description:last-child");
  if (settingsDescription) {
    settingsDescription.textContent = "Ustawienia stylu zapisują się lokalnie w tej przeglądarce. Czat wysyła wiadomości do backendu AI.";
  }

  async function askAI(userText) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 55000);

    try {
      const res = await fetch(AI_WORKER_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userText,
          history: history,
          style: systemPrompt()
        }),
        signal: controller.signal
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error("HTTP " + res.status + " — " + (data.error || "Błąd serwera"));
      }

      const text = data.reply;
      if (typeof text !== "string" || !text.trim()) {
        throw new Error("Backend nie zwrócił odpowiedzi.");
      }

      history.push(
        { role: "user", content: userText },
        { role: "assistant", content: text.trim() }
      );
      history = history.slice(-12);
      return text.trim();

    } finally {
      clearTimeout(timer);
    }
  }

  document.addEventListener("submit", async function (event) {
    if (!event.target || event.target.id !== "chatForm") return;

    event.stopImmediatePropagation();
    event.preventDefault();

    if (chatReplyPending) return;

    const message = chatInput.value.trim();
    if (!message) return;

    if (userMessageCount >= MAX_USER_MESSAGES) {
      addChatMessage("Osiągnięto limit 50 wiadomości w tej sesji czatu. Odśwież stronę, aby rozpocząć nową sesję.", "mascot");
      chatSendButton.disabled = true;
      return;
    }

    userMessageCount += 1;
    try {
      sessionStorage.setItem(MESSAGE_COUNT_KEY, String(userMessageCount));
    } catch (e) {}

    chatReplyPending = true;
    chatSendButton.disabled = true;
    addChatMessage(message, "user");

    if (typeof recordStreakActivity === "function") {
      recordStreakActivity();
    }

    chatInput.value = "";

    const typing = document.createElement("div");
    typing.className = "chat-message mascot chat-typing";
    typing.setAttribute("aria-label", "Orzeszek pisze");
    typing.innerHTML = "<span></span><span></span><span></span>";

    chatMessages.append(typing);
    chatMessages.scrollTop = chatMessages.scrollHeight;

    let reply;

    try {
      reply = await askAI(message);
    } catch (err) {
      console.error("AI niedostępne:", err);
      reply = addChatStyle(answerFoodQuestion(message));
    }

    typing.remove();

    try {
      await streamChatMessage(reply);
    } finally {
      chatReplyPending = false;
      chatSendButton.disabled = false;
      chatInput.focus();
    }
  }, true);
})();
