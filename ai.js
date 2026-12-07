(function () {
  "use strict";

  const AI_WORKER_URL = window.TASTESHIFT_AI_ENDPOINT || "/api/chat";
  const MAX_USER_MESSAGES = 50;
  const MESSAGE_COUNT_KEY = "tasteshift_chat_message_count";
  const PLAN_KEY = "tasteshift.generated-diet-plan.v1";
  const GOALS_KEY = "tasteshift.selected-goals.v1";
  let history = [];
  let userMessageCount = 0;

  try {
    userMessageCount = Math.max(0, Number(sessionStorage.getItem(MESSAGE_COUNT_KEY)) || 0);
  } catch (error) {}

  if (typeof answerFoodQuestion !== "function" || typeof streamChatMessage !== "function") {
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
      const picked = Array.from(selectedStyleIds()).map(id => styleMap[id]).filter(Boolean);
      if (picked.length) tone = picked.join("; ");
    } catch (error) {}

    let knowledge = "";
    try {
      knowledge = readProductKnowledge({ textContent: "" }).map(product =>
        "- Produkt: " + product.name +
        (product.aliases && product.aliases.length ? " | aliasy: " + product.aliases.join(", ") : "") +
        " | informacje: " + product.fact +
        (product.replacement ? " | zamienniki: " + product.replacement : "")
      ).join("\n");
    } catch (error) {}

    return "Preferowany ton odpowiedzi: " + tone + ".\n" +
      "Pomagaj w pytaniach o jedzenie, składniki, przepisy, planowanie posiłków, odżywianie, zakupy, zamienniki, aktywność i codzienne nawyki. Jeśli pytanie wykracza poza jedzenie, odpowiedz ogólnie i uczciwie, bez udawania eksperta. Pamiętaj o kontekście rozmowy. Rozpoznawaj nazwy i aliasy produktów oraz korzystaj z bazy użytkownika. Nie wymyślaj faktów ani wartości odżywczych; zaznaczaj niepewność. Nie diagnozuj, nie zalecaj głodówek, restrykcyjnych diet ani niebezpiecznych celów. Plany posiłków mają być ogólną inspiracją, bez obietnic efektów i bez zastępowania dietetyka. Przy alergii, chorobie, ciąży lub objawach zalecaj konsultację ze specjalistą.\n" +
      (knowledge ? "Własna baza produktów użytkownika:\n" + knowledge : "");
  }

  const chatNote = document.querySelector(".chat-note");
  if (chatNote) chatNote.textContent = "Czat korzysta z usługi AI, aby przygotować odpowiedzi. Nie wpisuj danych wrażliwych. Limit: 50 wiadomości na sesję.";
  const settingsDescription = document.querySelector("#settingsPage .settings-page-description:last-child");
  if (settingsDescription) settingsDescription.textContent = "Ustawienia stylu zapisują się lokalnie w tej przeglądarce. Czat wysyła wiadomości do backendu AI.";

  async function askAI(userText) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch(AI_WORKER_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: userText, history: history.slice(-12), style: systemPrompt() }),
        signal: controller.signal
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Usługa AI chwilowo nie odpowiada.");
      if (typeof data.reply !== "string" || !data.reply.trim()) throw new Error("Usługa AI nie zwróciła odpowiedzi.");
      const reply = data.reply.trim();
      history.push({ role: "user", content: userText }, { role: "assistant", content: reply });
      history = history.slice(-12);
      return reply;
    } finally {
      window.clearTimeout(timer);
    }
  }

  function showReply(text) {
    return new Promise(resolve => {
      const message = document.createElement("div");
      message.className = "chat-message mascot";
      message.setAttribute("role", "listitem");
      chatMessages.append(message);
      let position = 0;
      const revealChunk = () => {
        position = Math.min(text.length, position + 28);
        message.textContent = text.slice(0, position);
        chatMessages.scrollTop = chatMessages.scrollHeight;
        if (position < text.length) window.requestAnimationFrame(revealChunk);
        else resolve();
      };
      revealChunk();
    });
  }

  const chatSendButton = chatForm.querySelector(".chat-send");
  document.addEventListener("submit", async event => {
    if (!event.target || event.target.id !== "chatForm") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (chatReplyPending) return;
    const text = chatInput.value.trim();
    if (!text) return;
    if (userMessageCount >= MAX_USER_MESSAGES) {
      addChatMessage("Wykorzystano limit 50 wiadomości w tej sesji czatu. Limit odnowi się po rozpoczęciu nowej sesji.", "mascot");
      chatSendButton.disabled = true;
      chatInput.disabled = true;
      return;
    }

    userMessageCount += 1;
    try { sessionStorage.setItem(MESSAGE_COUNT_KEY, String(userMessageCount)); } catch (error) {}
    chatReplyPending = true;
    chatSendButton.disabled = true;
    addChatMessage(text, "user");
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
      reply = await askAI(text);
    } catch (error) {
      console.warn("Czat AI chwilowo niedostępny:", error);
      try { reply = addChatStyle(answerFoodQuestion(text)); }
      catch (fallbackError) { reply = "Przepraszam, mam chwilową przerwę. Spróbuj ponownie za moment."; }
    }
    typing.remove();
    try { await showReply(reply); }
    finally {
      chatReplyPending = false;
      chatSendButton.disabled = userMessageCount >= MAX_USER_MESSAGES;
      chatInput.disabled = userMessageCount >= MAX_USER_MESSAGES;
      if (!chatInput.disabled) chatInput.focus();
    }
  }, true);

  function addGoalOption() {
    const goalList = document.querySelector("#goal-form .goal-list");
    if (!goalList || document.getElementById("goal-limit-product")) return;
    const wrapper = document.createElement("div");
    wrapper.className = "goal-option";
    wrapper.innerHTML = '<input id="goal-limit-product" name="goal" type="checkbox" value="ograniczyć wybrany produkt"><label for="goal-limit-product"><span class="goal-icon" aria-hidden="true">🍬</span><span class="goal-text">Ograniczyć wybrany produkt</span><span class="checkmark" aria-hidden="true"></span></label>';
    goalList.append(wrapper);

    const field = document.createElement("div");
    field.className = "product-field";
    field.id = "limit-product-field";
    const label = document.createElement("label");
    label.htmlFor = "limit-product-input";
    label.textContent = "Jaki produkt lub rodzaj chcesz ograniczyć?";
    const input = document.createElement("input");
    input.className = "product-input";
    input.id = "limit-product-input";
    input.type = "text";
    input.maxLength = 80;
    input.placeholder = "Np. słodycze, słodzone napoje";
    input.autocomplete = "off";
    input.tabIndex = -1;
    field.append(label, input);
    goalList.closest("fieldset").append(field);
  }

  function addWeightGoalFields() {
    const form = document.getElementById("goal-form");
    const measurements = form && form.querySelector(".measurements");
    if (!measurements || document.getElementById("target-weight")) return;
    const target = document.createElement("div");
    target.id = "target-weight-field";
    target.hidden = true;
    target.innerHTML = '<label class="field-label" for="target-weight">Waga docelowa</label><div class="input-with-unit"><input id="target-weight" name="targetWeight" type="number" inputmode="decimal" min="20" max="350" step="0.1" placeholder="Np. 65"><span class="unit" aria-hidden="true">kg</span></div>';
    measurements.append(target);
    const currentInput = document.getElementById("weight");
    const currentLabel = document.querySelector('label[for="weight"]');
    if (currentLabel) currentLabel.textContent = "Waga teraźniejsza";
    const hint = form.querySelector(".optional-note");
    if (hint) hint.id = "weight-optional-note";
    currentInput.setAttribute("aria-describedby", "weight-optional-note");
  }

  function updateGoalFields() {
    const lose = document.getElementById("goal-lose");
    const limited = document.getElementById("goal-limit-product");
    if (!lose || !limited) return;
    const current = document.getElementById("weight");
    const target = document.getElementById("target-weight");
    const targetField = document.getElementById("target-weight-field");
    const currentLabel = document.querySelector('label[for="weight"]');
    targetField.hidden = !lose.checked;
    target.required = lose.checked;
    current.required = lose.checked;
    if (currentLabel) currentLabel.innerHTML = lose.checked ? "Waga teraźniejsza <span aria-hidden=\"true\">(wymagana)</span>" : 'Waga <span aria-hidden="true">(opcjonalnie)</span>';
    const limitField = document.getElementById("limit-product-field");
    const limitInput = document.getElementById("limit-product-input");
    limitField.classList.toggle("is-visible", limited.checked);
    limitField.setAttribute("aria-hidden", String(!limited.checked));
    limitInput.required = limited.checked;
    limitInput.tabIndex = limited.checked ? 0 : -1;
    if (!limited.checked) limitInput.value = "";
    if (!lose.checked) target.value = "";
  }

  const weeklyMeals = [
    ["Owsianka z owocem i jogurtem", "Zupa warzywna z pieczywem i jajkiem", "Pieczony kurczak/tofu, kasza i warzywa", "Owoc lub jogurt"],
    ["Kanapki pełnoziarniste z twarożkiem i warzywami", "Kasza z warzywami i ciecierzycą", "Ryba/tofu, ziemniaki i surówka", "Garść orzechów lub owoc"],
    ["Jogurt naturalny, płatki i owoce", "Makaron pełnoziarnisty z sosem pomidorowym i fasolą", "Omlet lub tofu z warzywami i pieczywem", "Warzywa z hummusem"],
    ["Jajka/tofu, pieczywo i pomidor", "Sałatka z kaszą, warzywami i strączkami", "Gulasz warzywny z ryżem", "Owoc i jogurt"],
    ["Owsianka z jabłkiem i cynamonem", "Wrap z kurczakiem/tofu i warzywami", "Pieczone warzywa, kasza i sos jogurtowy", "Kanapka z pastą"],
    ["Twarożek/jogurt, owoce i pieczywo", "Zupa z soczewicy i pieczywo", "Domowa pizza na pełnoziarnistym spodzie z warzywami", "Owoc lub niewielka porcja ulubionej przekąski"],
    ["Placuszki owsiane z owocami", "Bowl z ryżem, warzywami i jajkiem/tofu", "Makaron z warzywami i sosem jogurtowym", "Jogurt naturalny lub warzywa"]
  ];
  const dayNames = ["Poniedziałek", "Wtorek", "Środa", "Czwartek", "Piątek", "Sobota", "Niedziela"];

  function createDietPlan(goals, currentWeight, targetWeight, limitedProduct) {
    const losing = goals.includes("schudnąć");
    const notes = [];
    if (losing) notes.push("Wybieraj regularne, sycące posiłki i spokojne porcje; nie stosuj głodówek ani restrykcyjnych ograniczeń. Tempo zmian powinno być bezpieczne i indywidualne.");
    if (goals.includes("przytyć")) notes.push("Dodawaj pożywne przekąski i źródła białka; jeśli masa ciała zmienia się niezamierzenie, porozmawiaj ze specjalistą.");
    if (goals.includes("jeść zdrowiej")) notes.push("Staraj się urozmaicać talerz warzywami/owocami, produktami zbożowymi i źródłem białka.");
    if (goals.includes("jeść regularniej")) notes.push("Dopasuj pory posiłków do swojego dnia; plan jest elastyczny.");
    if (limitedProduct) notes.push("Ograniczanie: " + limitedProduct + ". Nie musisz wprowadzać zakazu — zaplanuj mniejszą, świadomą porcję i wybierz zamiennik, gdy masz na to ochotę.");
    if (!notes.length) notes.push("To elastyczna inspiracja na regularne, różnorodne posiłki — zamieniaj dania według preferencji i dostępnych składników.");
    return {
      goals,
      currentWeight: currentWeight || "",
      targetWeight: targetWeight || "",
      limitedProduct: limitedProduct || "",
      notes,
      days: weeklyMeals.map((meals, index) => ({ day: dayNames[index], meals: meals.slice() }))
    };
  }

  function displayDietPlan() {
    const host = document.querySelector("#plannerPage .week-area");
    if (!host) return;
    let plan;
    try { plan = JSON.parse(localStorage.getItem(PLAN_KEY) || "null"); } catch (error) { plan = null; }
    let section = document.getElementById("generatedDietPlan");
    if (!plan || !Array.isArray(plan.days)) {
      if (section) section.remove();
      return;
    }
    if (!section) {
      section = document.createElement("section");
      section.id = "generatedDietPlan";
      section.className = "generated-diet-plan";
      section.setAttribute("aria-live", "polite");
      const toolbar = host.querySelector(".week-toolbar");
      toolbar.insertAdjacentElement("afterend", section);
    }
    section.replaceChildren();
    const title = document.createElement("h2");
    title.textContent = "Twój przykładowy plan posiłków";
    section.append(title);
    const intro = document.createElement("p");
    intro.textContent = "Plan jest ogólną inspiracją, nie indywidualną dietą medyczną. Dostosuj porcje i składniki do siebie.";
    section.append(intro);
    plan.notes.forEach(note => {
      const paragraph = document.createElement("p");
      paragraph.textContent = note;
      section.append(paragraph);
    });
    const list = document.createElement("div");
    list.className = "generated-diet-days";
    plan.days.forEach(day => {
      const card = document.createElement("article");
      const heading = document.createElement("h3");
      heading.textContent = day.day;
      card.append(heading);
      const meals = document.createElement("p");
      meals.textContent = "Śniadanie: " + day.meals[0] + "\nObiad: " + day.meals[1] + "\nKolacja: " + day.meals[2] + "\nPrzekąska (opcjonalnie): " + day.meals[3];
      card.append(meals);
      list.append(card);
    });
    section.append(list);
  }

  function installPlanUI() {
    addGoalOption();
    addWeightGoalFields();
    const form = document.getElementById("goal-form");
    if (!form) return;
    form.addEventListener("change", event => {
      if (event.target.name === "goal") updateGoalFields();
    });
    updateGoalFields();

    document.addEventListener("submit", event => {
      if (!event.target || event.target.id !== "goal-form") return;
      const selected = Array.from(form.querySelectorAll('input[name="goal"]:checked'));
      const lose = document.getElementById("goal-lose").checked;
      const current = document.getElementById("weight");
      const target = document.getElementById("target-weight");
      const limitedProduct = document.getElementById("goal-limit-product").checked;
      const product = document.getElementById("limit-product-input");
      const feedback = document.getElementById("feedback");
      if (lose && Number(target.value) >= Number(current.value)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        feedback.textContent = "Waga docelowa powinna być niższa od teraźniejszej przy celu „Schudnąć”.";
        feedback.classList.add("error");
        target.focus();
        return;
      }
      if (selected.length > 3) {
        event.preventDefault();
        event.stopImmediatePropagation();
        feedback.textContent = "Możesz zaznaczyć maksymalnie 3 cele.";
        feedback.classList.add("error");
        return;
      }
      if (!form.reportValidity()) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      const goals = selected.map(item => item.value);
      const plan = createDietPlan(goals, current.value, lose ? target.value : "", limitedProduct ? product.value.trim() : "");
      try {
        localStorage.setItem(PLAN_KEY, JSON.stringify(plan));
        localStorage.setItem(GOALS_KEY, JSON.stringify({ configured: true, goals, weight: current.value, targetWeight: lose ? target.value : "", limitedProduct: limitedProduct ? product.value.trim() : "" }));
      } catch (error) { console.warn("Nie udało się zapisać planu lokalnie.", error); }
    }, true);
    window.addEventListener("hashchange", displayDietPlan);
    displayDietPlan();
  }

  installPlanUI();
})();
