// js/ui.js
// UI module: renders questions/options and results, handles option clicks (defensive)
(function (global) {
  // ----- DOM refs -----
  const startScreen = document.getElementById("screen-start");
  const quizScreen = document.getElementById("screen-quiz");
  const resultsScreen = document.getElementById("screen-results");
  const categorySelect = document.getElementById("category");
  const difficultySelect = document.getElementById("difficulty");
  const defaultTimeInput = document.getElementById("defaultTime");
  const metaInfo = document.getElementById("metaInfo");
  const questionCounterEl = document.getElementById("question-counter");
  const timerDisplayEl = document.getElementById("timer-display");
  const timerBarEl = document.getElementById("timer-bar");
  const questionTextEl = document.getElementById("question-text");
  const answerOptionsEl = document.getElementById("answer-options");

  // results DOM
  const resTotal = document.getElementById("resTotal");
  const resCorrect = document.getElementById("resCorrect");
  const resIncorrect = document.getElementById("resIncorrect");
  const resPercent = document.getElementById("resPercent");
  const perQuestionTable = document.getElementById("perQuestionTable");
  const pieCanvas = document.getElementById("pieChart");
  const timeBarCanvas = document.getElementById("timeBar");

  // ----- internal state -----
  let questions = []; // current quiz questions
  let userAnswers = []; // { selectedIndex: number|null, timeSpent:number }
  let currentIndex = 0;

  // ----- helpers -----
  function escapeHtml(text) {
    if (text === null || text === undefined) return "";
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function clearChildren(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  // Visual selection helper
  function visuallySelectOption(optionButton) {
    Array.from(answerOptionsEl.children).forEach((c) =>
      c.classList.remove("ring-2", "ring-blue-500", "option-selected")
    );
    if (optionButton)
      optionButton.classList.add("ring-2", "ring-blue-500", "option-selected");
  }

  // ----- public API functions -----
  function initUI(allQuestions) {
    // populate category select from data
    const cats = Array.from(new Set(allQuestions.map((q) => q.category)));
    categorySelect.innerHTML = "";
    cats.forEach((c) => {
      const o = document.createElement("option");
      o.value = c;
      o.text = c.charAt(0).toUpperCase() + c.slice(1);
      categorySelect.appendChild(o);
    });
  }

  function startQuiz(filteredQuestions) {
    questions = filteredQuestions.slice();
    userAnswers = questions.map(() => ({ selectedIndex: null, timeSpent: 0 }));
    currentIndex = 0;
    showQuestion();
    // Switch screens
    startScreen.classList.add("hidden");
    resultsScreen.classList.add("hidden");
    quizScreen.classList.remove("hidden");
  }

  function showQuestion() {
    if (!questions || questions.length === 0) return;
    if (currentIndex < 0) currentIndex = 0;
    if (currentIndex >= questions.length) return;

    const q = questions[currentIndex];

    // Update UI meta
    questionCounterEl.textContent = `Question ${currentIndex + 1} / ${
      questions.length
    }`;
    metaInfo.textContent = `Category: ${q.category} • Difficulty: ${q.difficulty}`;
    questionTextEl.innerHTML = escapeHtml(q.question);

    // Render options defensively
    clearChildren(answerOptionsEl);
    q.options.forEach((opt, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className =
        "w-full p-3 bg-gray-700 rounded text-left hover:bg-gray-600 focus:outline-none";
      btn.setAttribute("data-index", String(idx));
      btn.setAttribute("role", "button");
      btn.setAttribute("tabindex", "0");
      btn.innerHTML = `<span class="inline-block w-6 mr-2 text-gray-300">${
        idx + 1
      }.</span> ${escapeHtml(opt)}`;

      // Click handler (defensive)
      btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        console.log("Option clicked:", {
          questionIndex: currentIndex,
          optionIndex: idx,
          optionText: opt,
        });

        // Visual feedback immediately
        visuallySelectOption(btn);

        // If QuizMain.recordSelection exists, call it. Otherwise save locally.
        if (
          window.QuizMain &&
          typeof window.QuizMain.recordSelection === "function"
        ) {
          try {
            window.QuizMain.recordSelection(idx);
            // recordSelection in main should also stop timer; but store a UI highlight as well
          } catch (err) {
            console.warn("QuizMain.recordSelection threw:", err);
            // fallback: save to internal userAnswers
            userAnswers[currentIndex] = {
              selectedIndex: idx,
              timeSpent: userAnswers[currentIndex]?.timeSpent || 0,
            };
          }
        } else {
          // fallback: save locally in UI state (so selection persists)
          userAnswers[currentIndex] = {
            selectedIndex: idx,
            timeSpent: userAnswers[currentIndex]?.timeSpent || 0,
          };
          console.warn(
            "QuizMain.recordSelection not available — selection saved locally.",
            userAnswers[currentIndex]
          );
        }
      });

      // Keyboard activation (Space/Enter)
      btn.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          btn.click();
        }
      });

      // Restore previously selected state (if any)
      if (
        userAnswers[currentIndex] &&
        userAnswers[currentIndex].selectedIndex === idx
      ) {
        btn.classList.add("ring-2", "ring-blue-500", "option-selected");
      }

      answerOptionsEl.appendChild(btn);
    });

    // Start timer for this question (main handles actual timer)
    const seconds =
      typeof q.timeLimit === "number" && q.timeLimit > 0
        ? q.timeLimit
        : parseInt(defaultTimeInput.value, 10) || 15;

    // Use QuizMain.startTimerForQuestion if available (defensive)
    if (
      window.QuizMain &&
      typeof window.QuizMain.startTimerForQuestion === "function"
    ) {
      try {
        window.QuizMain.startTimerForQuestion(seconds);
      } catch (err) {
        console.warn("QuizMain.startTimerForQuestion threw:", err);
      }
    } else {
      // If timer not ready yet, ensure UI shows seconds
      timerDisplayEl.textContent = seconds + "s";
      timerBarEl.style.width = "100%";
      console.warn("QuizMain not available yet; timer not started by UI.");
    }
  }

  function renderResults(resultsObj) {
    // Summary numbers
    resTotal.innerText = resultsObj.total;
    resCorrect.innerText = resultsObj.correct;
    resIncorrect.innerText = resultsObj.incorrect;
    resPercent.innerText = resultsObj.percent + "%";

    // Per-question table
    perQuestionTable.innerHTML = "";
    resultsObj.rows.forEach((r) => {
      const tr = document.createElement("tr");
      tr.innerHTML =
        `<td class="px-2 py-1 text-xs text-gray-300">${r.idx}</td>` +
        `<td class="px-2 py-1 text-xs text-gray-200">${escapeHtml(
          r.question
        )}</td>` +
        `<td class="px-2 py-1 text-xs">${escapeHtml(r.your)}</td>` +
        `<td class="px-2 py-1 text-xs">${escapeHtml(r.correct)}</td>` +
        `<td class="px-2 py-1 text-xs">${r.time}</td>`;
      perQuestionTable.appendChild(tr);
    });

    // Charts (results module)
    if (
      window.QuizResults &&
      typeof window.QuizResults.renderCharts === "function"
    ) {
      try {
        window.QuizResults.renderCharts(
          pieCanvas,
          timeBarCanvas,
          resultsObj.correct,
          resultsObj.incorrect,
          resultsObj.rows.map((r) => r.time),
          resultsObj.rows.map((r) => r.isCorrect)
        );
      } catch (err) {
        console.warn("QuizResults.renderCharts failed:", err);
      }
    } else {
      console.warn("QuizResults not available; charts won't render.");
    }
  }

  // ----- getters/setters used by main.js -----
  function getQuestions() {
    return questions;
  }
  function getUserAnswers() {
    return userAnswers;
  }
  function setUserAnswer(index, payload) {
    userAnswers[index] = payload;
  }
  function setCurrentIndex(i) {
    currentIndex = i;
  }
  function getCurrentIndex() {
    return currentIndex;
  }
  function hideQuizShowResults() {
    quizScreen.classList.add("hidden");
    resultsScreen.classList.remove("hidden");
  }
  function showHome() {
    resultsScreen.classList.add("hidden");
    quizScreen.classList.add("hidden");
    startScreen.classList.remove("hidden");
  }

  // Expose public API
  global.QuizUI = {
    initUI,
    startQuiz,
    showQuestion,
    renderResults,
    getQuestions,
    getUserAnswers,
    setUserAnswer,
    setCurrentIndex,
    getCurrentIndex,
    hideQuizShowResults,
    showHome,
  };
})(window);
