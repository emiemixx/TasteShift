(function () {
  "use strict";

  // Use this Vercel deployment's own API route to avoid cross-origin CORS failures.
  const AI_WORKER_URL = window.TASTESHIFT_AI_ENDPOINT || "/api/chat";
  const MAX_USER_MESSAGES = 50;
  const MESSAGE_COUNT_KEY = "tasteshift_chat_message_count";
  const SETTINGS_TUTORIAL_PROMPT = "Kliknij trzy kropki u góry i wybierz tryb i styl.";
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
      "Rozpoznawaj wszystkie nazwy i aliasy produktów. Uwzględniaj informacje oraz zamienniki z własnej bazy użytkownika, jeśli pytanie dotyczy danego produktu.\n" +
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

  // Keep the style menu unavailable until Orzeszek has pointed it out in the welcome guide.
  const menuToggle = document.getElementById("menuToggle");
  const speechText = document.getElementById("speechText");
  if (menuToggle && speechText) {
    const updateMenuAvailability = () => {
      const pointedOut = speechText.textContent.trim() === SETTINGS_TUTORIAL_PROMPT;
      menuToggle.disabled = !pointedOut;
      menuToggle.setAttribute("aria-disabled", String(!pointedOut));
      menuToggle.title = pointedOut ? "Wybierz tryb i styl" : "Poczekaj, aż Orzeszek pokaże ustawienia";
    };
    updateMenuAvailability();
    new MutationObserver(updateMenuAvailability).observe(speechText, {
      childList: true,
      characterData: true,
      subtree: true
    });
  }

  // When the weight-loss goal is selected, require current and target weights.
  const goalForm = document.getElementById("goal-form");
  const loseGoal = document.getElementById("goal-lose");
  const currentWeight = document.getElementById("weight");
  const currentWeightLabel = document.querySelector('label[for="weight"]');
  if (goalForm && loseGoal && currentWeight) {
    const weightGrid = currentWeight.closest(".measurements");
    const targetField = document.createElement("div");
    targetField.className = "weight-target-field";
    targetField.hidden = true;

    const targetLabel = document.createElement("label");
    targetLabel.className = "field-label";
    targetLabel.htmlFor = "targetWeight";
    targetLabel.textContent = "Waga docelowa";

    const targetWrap = document.createElement("div");
    targetWrap.className = "input-with-unit";
    const targetWeight = document.createElement("input");
    targetWeight.id = "targetWeight";
    targetWeight.name = "targetWeight";
    targetWeight.type = "number";
    targetWeight.inputMode = "decimal";
    targetWeight.min = "20";
    targetWeight.max = "350";
    targetWeight.step = "0.1";
    targetWeight.placeholder = "Np. 65";
    targetWeight.setAttribute("aria-describedby", "targetWeightHint");
    const targetUnit = document.createElement("span");
    targetUnit.className = "unit";
    targetUnit.textContent = "kg";
    targetWrap.append(targetWeight, targetUnit);
    const targetHint = document.createElement("p");
    targetHint.className = "optional-note";
    targetHint.id = "targetWeightHint";
    targetHint.textContent = "Wpisz wagę, do której chcesz dążyć. Bez presji — możesz zmienić cel później.";
    targetField.append(targetLabel, targetWrap, targetHint);
    if (weightGrid) weightGrid.insertAdjacentElement("afterend", targetField);

    const updateWeightFields = () => {
      const isLosingWeight = loseGoal.checked;
      currentWeight.required = isLosingWeight;
      targetWeight.required = isLosingWeight;
      targetField.hidden = !isLosingWeight;
      if (currentWeightLabel) {
        currentWeightLabel.textContent = isLosingWeight ? "Waga teraźniejsza" : "Waga (opcjonalnie)";
      }
      if (!isLosingWeight) targetWeight.value = "";
    };

    loseGoal.addEventListener("change", updateWeightFields);
    updateWeightFields();

    // The existing form handler saves its normal fields; persist the extra target field too.
    goalForm.addEventListener("submit", () => {
      if (!loseGoal.checked) return;
      try {
        const key = "tasteshift.selected-goals.v1";
        const saved = JSON.parse(localStorage.getItem(key) || "null");
        if (saved && typeof saved === "object") {
          saved.weight = currentWeight.value;
          saved.targetWeight = targetWeight.value;
          localStorage.setItem(key, JSON.stringify(saved));
        }
      } catch (error) {
        console.warn("Nie udało się zapisać wagi docelowej.", error);
      }
    });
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
    if (typeof recordStreakActivity === "function") recordStreakActivity();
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
