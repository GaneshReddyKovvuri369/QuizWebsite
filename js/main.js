// js/main.js
// Replaces previous main.js - timer will NOT stop when user selects an option.
// Timer only resets when a new question is shown. Option to auto-advance on select.

document.addEventListener("DOMContentLoaded", function () {
  const startBtn = document.getElementById("start-btn");
  const loadAllBtn = document.getElementById("loadAllBtn");
  const prevBtn = document.getElementById("prevBtn");
  const nextBtn = document.getElementById("nextBtn");
  const submitBtn = document.getElementById("submitBtn");
  const retakeBtn = document.getElementById("retakeBtn");
  const homeBtn = document.getElementById("homeBtn");
  const categorySel = document.getElementById("category");
  const difficultySel = document.getElementById("difficulty");
  const defaultTimeInput = document.getElementById("defaultTime");

  // If true: selecting an option will immediately advance to the next question.
  // If false: selecting only records the answer; timer keeps running so user can change answer until time expires.
  const AUTO_ADVANCE_ON_SELECT = false;

  // initialize UI categories from data
  if (window.QuizUI && window.QuizData) {
    QuizUI.initUI(QuizData.getQuestions());
  } else {
    console.warn(
      "QuizUI or QuizData missing during init. Check data.js/ui.js order."
    );
  }

  loadAllBtn.addEventListener("click", () => {
    if (!Array.from(categorySel.options).some((o) => o.value === "all")) {
      const opt = document.createElement("option");
      opt.value = "all";
      opt.text = "All";
      categorySel.appendChild(opt);
    }
    alert("All categories enabled");
  });

  // helper shuffle
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Start quiz
  startBtn.addEventListener("click", () => {
    const category = categorySel.value;
    const difficulty = difficultySel.value;
    let pool = QuizData.getQuestions().filter(
      (q) =>
        (category === "all" ? true : q.category === category) &&
        q.difficulty === difficulty
    );
    if (pool.length === 0) {
      pool = QuizData.getQuestions().filter((q) =>
        category === "all" ? true : q.category === category
      );
    }
    pool = shuffle(pool).slice(0, 10);
    if (pool.length === 0) {
      alert("No questions available for this selection.");
      return;
    }
    QuizUI.startQuiz(pool);
    updateNavButtons();
  });

  // Expose a Main object to be used by UI timer/calls
  window.QuizMain = {
    // Start timer for a new question (this will stop previous timer internally)
    startTimerForQuestion: (seconds) => {
      // defensive
      if (!window.QuizTimer) {
        console.warn("QuizTimer not found - cannot start timer");
        return;
      }

      QuizTimer.start(
        seconds,
        (remaining, total) => {
          // tick callback
          const display = document.getElementById("timer-display");
          const bar = document.getElementById("timer-bar");
          if (display) display.textContent = remaining + "s";
          if (bar) {
            const pct = Math.max(0, (remaining / total) * 100);
            bar.style.width = pct + "%";
          }
        },
        () => {
          // on timer end for current question
          const idx = QuizUI.getCurrentIndex();
          const elapsed = QuizTimer.elapsedSeconds();
          const ua = QuizUI.getUserAnswers()[idx] || {
            selectedIndex: null,
            timeSpent: 0,
          };
          ua.timeSpent = Math.round(elapsed * 100) / 100;
          QuizUI.setUserAnswer(idx, ua);

          // If last question, finalize; else advance
          if (idx < QuizUI.getQuestions().length - 1) {
            QuizUI.setCurrentIndex(idx + 1);
            // When showing next question, QuizUI.showQuestion will call QuizMain.startTimerForQuestion again
            QuizUI.showQuestion();
          } else {
            finalize();
          }
          updateNavButtons();
        }
      );
    },

    // Record a selection but DO NOT stop the timer (unless AUTO_ADVANCE_ON_SELECT)
    recordSelection: (optionIndex) => {
      const idx = QuizUI.getCurrentIndex();
      const elapsed = QuizTimer ? QuizTimer.elapsedSeconds() : 0;
      const ua = QuizUI.getUserAnswers()[idx] || {
        selectedIndex: null,
        timeSpent: 0,
      };
      ua.selectedIndex = optionIndex;
      ua.timeSpent = Math.round(elapsed * 100) / 100;
      QuizUI.setUserAnswer(idx, ua);

      console.log("Recorded selection (no timer stop):", {
        questionIndex: idx,
        optionIndex,
        ua,
      });

      // If auto advance is enabled, stop current timer and move to next question immediately
      if (AUTO_ADVANCE_ON_SELECT) {
        if (QuizTimer) QuizTimer.stop();
        if (idx < QuizUI.getQuestions().length - 1) {
          QuizUI.setCurrentIndex(idx + 1);
          QuizUI.showQuestion();
        } else {
          finalize();
        }
        updateNavButtons();
      }
    },
  };

  // prev/next behavior: store timeSpent if not yet stored and navigate (timer will be restarted by showQuestion)
  document.getElementById("prevBtn").addEventListener("click", () => {
    if (QuizTimer) QuizTimer.stop(); // when user explicitly navigates we stop current timer then restart when showing question
    const i = QuizUI.getCurrentIndex();
    const elapsed = QuizTimer ? QuizTimer.elapsedSeconds() : 0;
    const ua = QuizUI.getUserAnswers()[i] || {
      selectedIndex: null,
      timeSpent: 0,
    };
    if (!ua.timeSpent) ua.timeSpent = Math.round(elapsed * 100) / 100;
    QuizUI.setUserAnswer(i, ua);
    if (i > 0) {
      QuizUI.setCurrentIndex(i - 1);
      QuizUI.showQuestion();
    }
    updateNavButtons();
  });

  document.getElementById("nextBtn").addEventListener("click", () => {
    if (QuizTimer) QuizTimer.stop();
    const i = QuizUI.getCurrentIndex();
    const elapsed = QuizTimer ? QuizTimer.elapsedSeconds() : 0;
    const ua = QuizUI.getUserAnswers()[i] || {
      selectedIndex: null,
      timeSpent: 0,
    };
    if (!ua.timeSpent) ua.timeSpent = Math.round(elapsed * 100) / 100;
    QuizUI.setUserAnswer(i, ua);
    if (i < QuizUI.getQuestions().length - 1) {
      QuizUI.setCurrentIndex(i + 1);
      QuizUI.showQuestion();
    }
    updateNavButtons();
  });

  // Submit explicit
  submitBtn.addEventListener("click", () => {
    if (QuizTimer) QuizTimer.stop();
    const i = QuizUI.getCurrentIndex();
    const elapsed = QuizTimer ? QuizTimer.elapsedSeconds() : 0;
    const ua = QuizUI.getUserAnswers()[i] || {
      selectedIndex: null,
      timeSpent: 0,
    };
    if (!ua.timeSpent) ua.timeSpent = Math.round(elapsed * 100) / 100;
    QuizUI.setUserAnswer(i, ua);
    finalize();
  });

  // Retake and home
  retakeBtn.addEventListener("click", () => {
    const q = QuizUI.getQuestions();
    QuizUI.startQuiz(q);
    updateNavButtons();
  });
  homeBtn.addEventListener("click", () => {
    if (QuizTimer) QuizTimer.stop();
    QuizUI.showHome();
  });

  // finalize: compute results and show results screen
  function finalize() {
    if (QuizTimer) QuizTimer.stop();
    // ensure current question time captured
    const i = QuizUI.getCurrentIndex();
    const elapsed = QuizTimer ? QuizTimer.elapsedSeconds() : 0;
    const ua = QuizUI.getUserAnswers()[i] || {
      selectedIndex: null,
      timeSpent: 0,
    };
    if (!ua.timeSpent) ua.timeSpent = Math.round(elapsed * 100) / 100;
    QuizUI.setUserAnswer(i, ua);

    const results = QuizResults.computeResults(
      QuizUI.getQuestions(),
      QuizUI.getUserAnswers()
    );
    QuizUI.renderResults(results);
    QuizUI.hideQuizShowResults();
  }

  function updateNavButtons() {
    const i = QuizUI.getCurrentIndex();
    document.getElementById("prevBtn").disabled = i === 0;
    document.getElementById("nextBtn").disabled =
      i >= QuizUI.getQuestions().length - 1;
  }

  // keyboard support
  document.addEventListener("keydown", (e) => {
    if (document.getElementById("screen-quiz").classList.contains("hidden"))
      return;
    if (e.key === "ArrowRight") document.getElementById("nextBtn").click();
    else if (e.key === "ArrowLeft") document.getElementById("prevBtn").click();
    else if (e.key === "Enter") {
      const active = document.activeElement;
      if (
        active &&
        active.parentElement === document.getElementById("answer-options") &&
        active.dataset &&
        active.dataset.index
      )
        active.click();
    }
  });
}); // DOMContentLoaded
