(function () {
  "use strict";

  const STORAGE_KEY = "mmt_photo_quiz_v1";
  const LETTERS = ["А", "Б", "В", "Г"];

  const QUESTIONS = window.QUESTIONS || [];
  const TOPICS = window.TOPICS || [];
  const CHEATSHEET = window.CHEATSHEET || [];

  const topicById = {};
  TOPICS.forEach((t) => {
    topicById[t.id] = t;
  });

  const questionById = {};
  QUESTIONS.forEach((q) => {
    questionById[q.id] = q;
  });

  function loadState() {
    const fallback = {
      theme: "light",
      orderMode: "seq",
      answers: {},
      mistakes: [],
      bookmarks: [],
      allSession: null
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return {
        theme: parsed.theme === "dark" ? "dark" : "light",
        orderMode: parsed.orderMode === "shuffle" ? "shuffle" : "seq",
        answers: parsed.answers && typeof parsed.answers === "object" ? parsed.answers : {},
        mistakes: Array.isArray(parsed.mistakes) ? parsed.mistakes : [],
        bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
        allSession: parsed.allSession && Array.isArray(parsed.allSession.queue) ? parsed.allSession : null
      };
    } catch (_) {
      return fallback;
    }
  }

  let state = loadState();

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      // Игнорируем переполнение хранилища
    }
  }

  // Текущая активная сессия прохождения
  let activeSession = null;
  let currentScreen = "home";
  let resetConfirmTimer = null;
  let cheatActiveTopic = "all";

  // Элементы DOM
  const elMain = document.getElementById("mainView");
  const elTopbarBack = document.getElementById("topbarBack");
  const elTopbarBackArrow = document.getElementById("topbarBackArrow");
  const elTopbarTitle = document.getElementById("topbarTitle");
  const elThemeToggle = document.getElementById("themeToggle");
  const elMetaTheme = document.getElementById("metaThemeColor");

  const screenHome = document.getElementById("screenHome");
  const screenQuiz = document.getElementById("screenQuiz");
  const screenSummary = document.getElementById("screenSummary");
  const screenCheatsheet = document.getElementById("screenCheatsheet");

  const elHeroStats = document.getElementById("heroStats");
  const elHeroProgressFill = document.getElementById("heroProgressFill");
  const elAllModeDesc = document.getElementById("allModeDesc");
  const elOrderSeqBtn = document.getElementById("orderSeqBtn");
  const elOrderShuffleBtn = document.getElementById("orderShuffleBtn");
  const elBtnStartAll = document.getElementById("btnStartAll");
  const elBtnRestartAll = document.getElementById("btnRestartAll");
  const elBtnStartExam = document.getElementById("btnStartExam");
  const elBtnStartMistakes = document.getElementById("btnStartMistakes");
  const elMistakesDesc = document.getElementById("mistakesDesc");
  const elMistakesBadge = document.getElementById("mistakesBadge");
  const elBtnStartBookmarks = document.getElementById("btnStartBookmarks");
  const elBookmarksDesc = document.getElementById("bookmarksDesc");
  const elBookmarksBadge = document.getElementById("bookmarksBadge");
  const elBtnOpenCheatsheet = document.getElementById("btnOpenCheatsheet");
  const elTopicList = document.getElementById("topicList");
  const elBtnResetProgress = document.getElementById("btnResetProgress");

  const elQuizCounter = document.getElementById("quizCounter");
  const elQuizTopic = document.getElementById("quizTopic");
  const elBtnBookmark = document.getElementById("btnBookmark");
  const elQuizProgressFill = document.getElementById("quizProgressFill");
  const elQuestionText = document.getElementById("questionText");
  const elOptionsList = document.getElementById("optionsList");
  const elExplanationBox = document.getElementById("explanationBox");
  const elExplanationStatus = document.getElementById("explanationStatus");
  const elExplanationText = document.getElementById("explanationText");
  const elQuizFooter = document.getElementById("quizFooter");
  const elBtnSkip = document.getElementById("btnSkip");
  const elBtnNext = document.getElementById("btnNext");

  const elSummaryMode = document.getElementById("summaryMode");
  const elSummaryScore = document.getElementById("summaryScore");
  const elSummaryVerdict = document.getElementById("summaryVerdict");
  const elSummaryActions = document.getElementById("summaryActions");
  const elSummaryTopicsBlock = document.getElementById("summaryTopicsBlock");
  const elSummaryTopics = document.getElementById("summaryTopics");
  const elSummaryMistakesBlock = document.getElementById("summaryMistakesBlock");
  const elSummaryMistakesList = document.getElementById("summaryMistakesList");

  const elCheatSearch = document.getElementById("cheatSearch");
  const elCheatSearchClear = document.getElementById("cheatSearchClear");
  const elCheatTabs = document.getElementById("cheatTabs");
  const elCheatContent = document.getElementById("cheatContent");

  function applyTheme(theme) {
    if (theme === "dark") {
      document.documentElement.setAttribute("data-theme", "dark");
      elThemeToggle.textContent = "Светлая тема";
      elMetaTheme.setAttribute("content", "#131312");
    } else {
      document.documentElement.removeAttribute("data-theme");
      elThemeToggle.textContent = "Тёмная тема";
      elMetaTheme.setAttribute("content", "#F7F6F2");
    }
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function buildSessionItem(question) {
    const indices = shuffleArray([0, 1, 2, 3]);
    const options = indices.map((origIdx) => question.options[origIdx]);
    const correctIndex = indices.indexOf(question.correct);
    return {
      questionId: question.id,
      options: options,
      correctIndex: correctIndex,
      selectedIndex: null,
      isCorrect: null
    };
  }

  function showScreen(name, topTitle) {
    currentScreen = name;
    screenHome.hidden = name !== "home";
    screenQuiz.hidden = name !== "quiz";
    screenSummary.hidden = name !== "summary";
    screenCheatsheet.hidden = name !== "cheatsheet";

    const isQuiz = name === "quiz";
    elQuizFooter.hidden = !isQuiz;
    elMain.classList.toggle("has-quiz-footer", isQuiz);

    const isHome = name === "home";
    elTopbarBackArrow.hidden = isHome;
    elTopbarTitle.textContent = topTitle || "Фотография";

    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function pluralQuestions(n) {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return "вопрос";
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "вопроса";
    return "вопросов";
  }

  function renderHome() {
    showScreen("home", "Фотография");

    const answeredEntries = Object.values(state.answers);
    const totalAnswered = answeredEntries.length;
    const totalCorrect = answeredEntries.filter((x) => x.isCorrect).length;
    const acc = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;

    if (totalAnswered === 0) {
      elHeroStats.textContent = "Пройдено 0 из " + QUESTIONS.length;
    } else {
      elHeroStats.textContent =
        "Пройдено " + totalAnswered + " из " + QUESTIONS.length + ", верно " + acc + "%";
    }
    elHeroProgressFill.style.width = Math.round((totalAnswered / QUESTIONS.length) * 100) + "%";

    // Переключатель порядка
    elOrderSeqBtn.classList.toggle("is-active", state.orderMode === "seq");
    elOrderShuffleBtn.classList.toggle("is-active", state.orderMode === "shuffle");

    // Режим «Все 100 вопросов»
    const saved = state.allSession;
    if (saved && saved.items && saved.index < saved.items.length) {
      const doneInSession = saved.items.filter((it) => it.selectedIndex !== null).length;
      elBtnStartAll.textContent = "Продолжить с " + (saved.index + 1) + " из " + saved.items.length;
      elAllModeDesc.textContent = "Отвечено " + doneInSession + " из " + saved.items.length;
      elBtnRestartAll.hidden = false;
    } else {
      elBtnStartAll.textContent = "Начать";
      elAllModeDesc.textContent = "Полный банк по всем темам курса";
      elBtnRestartAll.hidden = true;
    }

    // Ошибки
    const mCount = state.mistakes.length;
    elMistakesBadge.textContent = String(mCount);
    elBtnStartMistakes.disabled = mCount === 0;
    elMistakesDesc.textContent =
      mCount === 0 ? "Пока нет ошибок" : mCount + " " + pluralQuestions(mCount) + " к разбору";

    // Отложенные
    const bCount = state.bookmarks.length;
    elBookmarksBadge.textContent = String(bCount);
    elBtnStartBookmarks.disabled = bCount === 0;
    elBookmarksDesc.textContent =
      bCount === 0 ? "Закладки для повтора" : bCount + " " + pluralQuestions(bCount) + " в списке";

    // Темы
    elTopicList.innerHTML = "";
    TOPICS.forEach((topic) => {
      const topicQs = QUESTIONS.filter((q) => q.topic === topic.id);
      const answeredInTopic = topicQs.filter((q) => state.answers[q.id]);
      const correctInTopic = answeredInTopic.filter((q) => state.answers[q.id].isCorrect);
      const pct = Math.round((answeredInTopic.length / topicQs.length) * 100);

      let statText = "0 из " + topicQs.length;
      if (answeredInTopic.length > 0) {
        const topicAcc = Math.round((correctInTopic.length / answeredInTopic.length) * 100);
        statText = answeredInTopic.length + " из " + topicQs.length + ", верно " + topicAcc + "%";
      }

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "topic-item";
      btn.innerHTML =
        '<div class="topic-row">' +
          '<span class="topic-name">' + escapeHtml(topic.title) + "</span>" +
          '<span class="topic-stat">' + escapeHtml(statText) + "</span>" +
        "</div>" +
        '<div class="progress-track progress-thin" aria-hidden="true">' +
          '<div class="progress-fill" style="width: ' + pct + '%"></div>' +
        "</div>";
      btn.addEventListener("click", () => {
        startTopicQuiz(topic.id);
      });
      elTopicList.appendChild(btn);
    });

    // Сброс подтверждения
    resetResetButton();
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function startSession(config) {
    const items = config.questions.map(buildSessionItem);
    activeSession = {
      mode: config.mode,
      title: config.title,
      topicId: config.topicId || null,
      items: items,
      index: 0
    };
    if (config.mode === "all") {
      persistAllSession();
    }
    renderQuestion();
  }

  function persistAllSession() {
    if (!activeSession || activeSession.mode !== "all") return;
    state.allSession = {
      queue: activeSession.items.map((it) => it.questionId),
      items: activeSession.items,
      index: activeSession.index
    };
    saveState();
  }

  function startAllQuiz(forceRestart) {
    if (!forceRestart && state.allSession && state.allSession.items && state.allSession.index < state.allSession.items.length) {
      activeSession = {
        mode: "all",
        title: "Все 100 вопросов",
        topicId: null,
        items: state.allSession.items,
        index: state.allSession.index
      };
      renderQuestion();
      return;
    }
    const list = state.orderMode === "shuffle" ? shuffleArray(QUESTIONS) : QUESTIONS.slice();
    startSession({
      mode: "all",
      title: "Все 100 вопросов",
      questions: list
    });
  }

  function startExamQuiz() {
    // Сбалансированная выборка: по 1 вопросу из каждой из 7 тем + 3 случайных из оставшихся
    const chosen = [];
    const chosenIds = new Set();

    TOPICS.forEach((t) => {
      const pool = QUESTIONS.filter((q) => q.topic === t.id);
      const pick = pool[Math.floor(Math.random() * pool.length)];
      if (pick) {
        chosen.push(pick);
        chosenIds.add(pick.id);
      }
    });

    const restPool = shuffleArray(QUESTIONS.filter((q) => !chosenIds.has(q.id)));
    for (let i = 0; i < restPool.length && chosen.length < 10; i++) {
      chosen.push(restPool[i]);
    }

    startSession({
      mode: "exam",
      title: "Пробный экзамен",
      questions: shuffleArray(chosen)
    });
  }

  function startMistakesQuiz() {
    const list = state.mistakes
      .map((id) => questionById[id])
      .filter(Boolean);
    if (list.length === 0) return;
    startSession({
      mode: "mistakes",
      title: "Работа над ошибками",
      questions: shuffleArray(list)
    });
  }

  function startBookmarksQuiz() {
    const list = state.bookmarks
      .map((id) => questionById[id])
      .filter(Boolean);
    if (list.length === 0) return;
    startSession({
      mode: "bookmarks",
      title: "Отложенные вопросы",
      questions: list
    });
  }

  function startTopicQuiz(topicId) {
    const topic = topicById[topicId];
    if (!topic) return;
    const list = QUESTIONS.filter((q) => q.topic === topicId);
    const ordered = state.orderMode === "shuffle" ? shuffleArray(list) : list;
    startSession({
      mode: "topic",
      title: topic.short,
      topicId: topicId,
      questions: ordered
    });
  }

  function renderQuestion() {
    if (!activeSession || activeSession.index >= activeSession.items.length) {
      renderSummary();
      return;
    }

    showScreen("quiz", activeSession.title);

    const item = activeSession.items[activeSession.index];
    const q = questionById[item.questionId];
    const topic = topicById[q.topic];
    const total = activeSession.items.length;

    elQuizCounter.textContent = (activeSession.index + 1) + " из " + total;
    elQuizTopic.textContent = topic ? topic.short : "";
    elQuizProgressFill.style.width = Math.round(((activeSession.index + 1) / total) * 100) + "%";

    const isBookmarked = state.bookmarks.includes(q.id);
    elBtnBookmark.setAttribute("aria-pressed", isBookmarked ? "true" : "false");
    elBtnBookmark.textContent = isBookmarked ? "В отложенных" : "Отложить";

    elQuestionText.textContent = q.q;
    elOptionsList.innerHTML = "";

    const answered = item.selectedIndex !== null;

    item.options.forEach((optText, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "option-btn";

      if (answered) {
        btn.disabled = true;
        if (idx === item.correctIndex) {
          btn.classList.add("is-correct");
        } else if (idx === item.selectedIndex) {
          btn.classList.add("is-wrong");
        } else {
          btn.classList.add("is-dim");
        }
      }

      btn.innerHTML =
        '<span class="option-letter">' + LETTERS[idx] + "</span>" +
        '<span class="option-label">' + escapeHtml(optText) + "</span>";

      btn.addEventListener("click", () => {
        handleAnswer(idx);
      });

      elOptionsList.appendChild(btn);
    });

    if (answered) {
      elExplanationBox.hidden = false;
      elExplanationBox.classList.toggle("is-ok", Boolean(item.isCorrect));
      elExplanationBox.classList.toggle("is-err", !item.isCorrect);
      elExplanationStatus.textContent = item.isCorrect ? "Верно" : "Неверно";
      elExplanationText.textContent = q.explanation;

      elBtnSkip.hidden = true;
      elBtnNext.hidden = false;
      elBtnNext.textContent =
        activeSession.index === total - 1 ? "Показать результат" : "Следующий вопрос";
    } else {
      elExplanationBox.hidden = true;
      elExplanationBox.classList.remove("is-ok", "is-err");
      elBtnSkip.hidden = false;
      elBtnNext.hidden = true;
    }
  }

  function handleAnswer(selectedIdx) {
    if (!activeSession) return;
    const item = activeSession.items[activeSession.index];
    if (item.selectedIndex !== null) return;

    const q = questionById[item.questionId];
    const isCorrect = selectedIdx === item.correctIndex;

    item.selectedIndex = selectedIdx;
    item.isCorrect = isCorrect;

    // Обновляем глобальную статистику
    state.answers[q.id] = {
      isCorrect: isCorrect,
      ts: Date.now()
    };

    if (isCorrect) {
      state.mistakes = state.mistakes.filter((id) => id !== q.id);
    } else if (!state.mistakes.includes(q.id)) {
      state.mistakes.push(q.id);
    }

    if (activeSession.mode === "all") {
      persistAllSession();
    } else {
      saveState();
    }

    renderQuestion();

    requestAnimationFrame(() => {
      if (!elExplanationBox.hidden) {
        elExplanationBox.scrollIntoView({ behavior: "smooth", block: "end" });
      }
    });
  }

  function goNextQuestion() {
    if (!activeSession) return;
    activeSession.index += 1;
    if (activeSession.mode === "all") {
      if (activeSession.index >= activeSession.items.length) {
        state.allSession = null;
        saveState();
      } else {
        persistAllSession();
      }
    }
    if (activeSession.index >= activeSession.items.length) {
      renderSummary();
    } else {
      renderQuestion();
    }
  }

  function skipQuestion() {
    if (!activeSession) return;
    const item = activeSession.items[activeSession.index];
    if (item.selectedIndex !== null) {
      goNextQuestion();
      return;
    }
    // Переносим пропущенный вопрос в конец текущей очереди, если остались ещё вопросы
    if (activeSession.index < activeSession.items.length - 1) {
      activeSession.items.splice(activeSession.index, 1);
      activeSession.items.push(item);
      if (activeSession.mode === "all") {
        persistAllSession();
      }
      renderQuestion();
    } else {
      goNextQuestion();
    }
  }

  function toggleBookmark() {
    if (!activeSession) return;
    const item = activeSession.items[activeSession.index];
    const qid = item.questionId;
    if (state.bookmarks.includes(qid)) {
      state.bookmarks = state.bookmarks.filter((id) => id !== qid);
    } else {
      state.bookmarks.push(qid);
    }
    saveState();
    const isBookmarked = state.bookmarks.includes(qid);
    elBtnBookmark.setAttribute("aria-pressed", isBookmarked ? "true" : "false");
    elBtnBookmark.textContent = isBookmarked ? "В отложенных" : "Отложить";
  }

  function renderSummary() {
    if (!activeSession) {
      renderHome();
      return;
    }

    showScreen("summary", "Результат");

    const answeredItems = activeSession.items.filter((it) => it.selectedIndex !== null);
    const total = activeSession.items.length;
    const correctCount = answeredItems.filter((it) => it.isCorrect).length;
    const pct = total > 0 ? Math.round((correctCount / total) * 100) : 0;

    elSummaryMode.textContent = activeSession.title;
    elSummaryScore.textContent = correctCount + " из " + total + " (" + pct + "%)";

    elSummaryVerdict.classList.remove("is-pass", "is-fail");
    if (activeSession.mode === "exam") {
      if (pct > 60) {
        elSummaryVerdict.textContent = "Зачётный порог выше 60% пройден";
        elSummaryVerdict.classList.add("is-pass");
      } else {
        elSummaryVerdict.textContent = "Ниже порога аттестации (нужно более 60%)";
        elSummaryVerdict.classList.add("is-fail");
      }
    } else {
      elSummaryVerdict.textContent =
        correctCount === total
          ? "Без единой ошибки"
          : "Ошибок: " + (answeredItems.length - correctCount);
      if (pct >= 60) {
        elSummaryVerdict.classList.add("is-pass");
      }
    }

    // Кнопки действий
    elSummaryActions.innerHTML = "";
    const wrongItems = answeredItems.filter((it) => !it.isCorrect);

    if (wrongItems.length > 0) {
      const btnRetryWrong = document.createElement("button");
      btnRetryWrong.type = "button";
      btnRetryWrong.className = "btn btn-accent btn-full";
      btnRetryWrong.textContent = "Разобрать ошибки этой сессии (" + wrongItems.length + ")";
      btnRetryWrong.addEventListener("click", () => {
        const qs = wrongItems.map((it) => questionById[it.questionId]).filter(Boolean);
        startSession({
          mode: "mistakes_session",
          title: "Разбор ошибок",
          questions: qs
        });
      });
      elSummaryActions.appendChild(btnRetryWrong);
    }

    if (activeSession.mode === "exam") {
      const btnNewExam = document.createElement("button");
      btnNewExam.type = "button";
      btnNewExam.className = wrongItems.length > 0 ? "btn btn-secondary btn-full" : "btn btn-accent btn-full";
      btnNewExam.textContent = "Новый пробный экзамен";
      btnNewExam.addEventListener("click", startExamQuiz);
      elSummaryActions.appendChild(btnNewExam);
    } else if (activeSession.mode === "topic" && activeSession.topicId) {
      const btnRepeatTopic = document.createElement("button");
      btnRepeatTopic.type = "button";
      btnRepeatTopic.className = wrongItems.length > 0 ? "btn btn-secondary btn-full" : "btn btn-accent btn-full";
      btnRepeatTopic.textContent = "Пройти тему ещё раз";
      btnRepeatTopic.addEventListener("click", () => startTopicQuiz(activeSession.topicId));
      elSummaryActions.appendChild(btnRepeatTopic);
    }

    const btnToHome = document.createElement("button");
    btnToHome.type = "button";
    btnToHome.className = "btn btn-secondary btn-full";
    btnToHome.textContent = "На главную";
    btnToHome.addEventListener("click", () => {
      activeSession = null;
      renderHome();
    });
    elSummaryActions.appendChild(btnToHome);

    // Разбивка по темам
    const byTopic = {};
    activeSession.items.forEach((it) => {
      const q = questionById[it.questionId];
      if (!byTopic[q.topic]) {
        byTopic[q.topic] = { total: 0, correct: 0 };
      }
      byTopic[q.topic].total += 1;
      if (it.isCorrect) byTopic[q.topic].correct += 1;
    });

    elSummaryTopics.innerHTML = "";
    const topicKeys = Object.keys(byTopic);
    elSummaryTopicsBlock.hidden = topicKeys.length <= 1;
    if (topicKeys.length > 1) {
      TOPICS.forEach((t) => {
        if (!byTopic[t.id]) return;
        const row = document.createElement("div");
        row.className = "summary-topic-row";
        row.innerHTML =
          '<span class="summary-topic-name">' + escapeHtml(t.short) + "</span>" +
          '<span class="summary-topic-val">' + byTopic[t.id].correct + " из " + byTopic[t.id].total + "</span>";
        elSummaryTopics.appendChild(row);
      });
    }

    // Список ошибок
    elSummaryMistakesList.innerHTML = "";
    elSummaryMistakesBlock.hidden = wrongItems.length === 0;
    wrongItems.forEach((it) => {
      const q = questionById[it.questionId];
      const card = document.createElement("div");
      card.className = "review-card";
      card.innerHTML =
        '<p class="review-q">' + escapeHtml(q.q) + "</p>" +
        '<p class="review-ans review-ans-wrong">Ваш ответ: ' + escapeHtml(it.options[it.selectedIndex]) + "</p>" +
        '<p class="review-ans review-ans-right">Верно: ' + escapeHtml(it.options[it.correctIndex]) + "</p>" +
        '<p class="review-exp">' + escapeHtml(q.explanation) + "</p>";
      elSummaryMistakesList.appendChild(card);
    });
  }

  // Шпаргалка
  function openCheatsheet() {
    showScreen("cheatsheet", "Шпаргалка");
    renderCheatsheetTabs();
    renderCheatsheetContent();
  }

  function renderCheatsheetTabs() {
    elCheatTabs.innerHTML = "";
    const tabs = [{ id: "all", label: "Все темы" }].concat(
      TOPICS.map((t) => ({ id: t.id, label: t.short }))
    );

    tabs.forEach((tab) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cheat-tab" + (cheatActiveTopic === tab.id ? " is-active" : "");
      btn.textContent = tab.label;
      btn.addEventListener("click", () => {
        cheatActiveTopic = tab.id;
        renderCheatsheetTabs();
        renderCheatsheetContent();
      });
      elCheatTabs.appendChild(btn);
    });
  }

  function renderCheatsheetContent() {
    const query = elCheatSearch.value.trim().toLowerCase();
    elCheatSearchClear.hidden = query.length === 0;
    elCheatContent.innerHTML = "";

    let matchCount = 0;

    CHEATSHEET.forEach((section) => {
      if (!query && cheatActiveTopic !== "all" && section.topicId !== cheatActiveTopic) {
        return;
      }

      const matchedBlocks = [];
      section.blocks.forEach((block) => {
        if (!query) {
          matchedBlocks.push(block);
          return;
        }
        const headingHit = block.heading.toLowerCase().includes(query) || section.title.toLowerCase().includes(query);
        const filteredItems = headingHit
          ? block.items
          : block.items.filter((item) => item.toLowerCase().includes(query));

        if (filteredItems.length > 0) {
          matchedBlocks.push({
            heading: block.heading,
            items: filteredItems
          });
        }
      });

      if (matchedBlocks.length === 0) return;

      const h = document.createElement("h2");
      h.className = "cheat-section-title";
      h.textContent = section.title;
      elCheatContent.appendChild(h);

      matchedBlocks.forEach((block) => {
        matchCount += 1;
        const card = document.createElement("div");
        card.className = "cheat-card";
        const itemsHtml = block.items
          .map((txt) => '<p class="cheat-item">' + escapeHtml(txt) + "</p>")
          .join("");
        card.innerHTML =
          '<h3 class="cheat-card-heading">' + escapeHtml(block.heading) + "</h3>" +
          '<div class="cheat-items">' + itemsHtml + "</div>";
        elCheatContent.appendChild(card);
      });
    });

    if (matchCount === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "По этому запросу ничего не найдено";
      elCheatContent.appendChild(empty);
    }
  }

  function resetResetButton() {
    if (resetConfirmTimer) {
      clearTimeout(resetConfirmTimer);
      resetConfirmTimer = null;
    }
    elBtnResetProgress.classList.remove("is-confirm");
    elBtnResetProgress.textContent = "Сбросить прогресс";
  }

  // Обработчики событий
  elThemeToggle.addEventListener("click", () => {
    state.theme = state.theme === "dark" ? "light" : "dark";
    applyTheme(state.theme);
    saveState();
  });

  elTopbarBack.addEventListener("click", () => {
    if (currentScreen === "home") return;
    if (currentScreen === "quiz" && activeSession && activeSession.mode === "all") {
      persistAllSession();
    }
    activeSession = null;
    renderHome();
  });

  elOrderSeqBtn.addEventListener("click", () => {
    if (state.orderMode === "seq") return;
    state.orderMode = "seq";
    state.allSession = null;
    saveState();
    renderHome();
  });

  elOrderShuffleBtn.addEventListener("click", () => {
    if (state.orderMode === "shuffle") return;
    state.orderMode = "shuffle";
    state.allSession = null;
    saveState();
    renderHome();
  });

  elBtnStartAll.addEventListener("click", () => startAllQuiz(false));
  elBtnRestartAll.addEventListener("click", () => startAllQuiz(true));
  elBtnStartExam.addEventListener("click", startExamQuiz);
  elBtnStartMistakes.addEventListener("click", startMistakesQuiz);
  elBtnStartBookmarks.addEventListener("click", startBookmarksQuiz);
  elBtnOpenCheatsheet.addEventListener("click", openCheatsheet);

  elBtnResetProgress.addEventListener("click", () => {
    if (!elBtnResetProgress.classList.contains("is-confirm")) {
      elBtnResetProgress.classList.add("is-confirm");
      elBtnResetProgress.textContent = "Нажмите ещё раз для сброса";
      resetConfirmTimer = setTimeout(resetResetButton, 4000);
      return;
    }
    state.answers = {};
    state.mistakes = [];
    state.bookmarks = [];
    state.allSession = null;
    saveState();
    renderHome();
  });

  elBtnBookmark.addEventListener("click", toggleBookmark);
  elBtnSkip.addEventListener("click", skipQuestion);
  elBtnNext.addEventListener("click", goNextQuestion);

  elCheatSearch.addEventListener("input", renderCheatsheetContent);
  elCheatSearchClear.addEventListener("click", () => {
    elCheatSearch.value = "";
    renderCheatsheetContent();
    elCheatSearch.focus();
  });

  // Клавиатурные сокращения на десктопе
  document.addEventListener("keydown", (e) => {
    if (currentScreen !== "quiz" || !activeSession) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    const item = activeSession.items[activeSession.index];
    if (!item) return;

    if (item.selectedIndex === null && ["1", "2", "3", "4"].includes(e.key)) {
      e.preventDefault();
      handleAnswer(Number(e.key) - 1);
    } else if (item.selectedIndex !== null && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      goNextQuestion();
    }
  });

  // Инициализация
  applyTheme(state.theme);
  renderHome();
})();
