// js/results.js
(function (global) {
  let pieChart = null,
    barChart = null;

  function renderCharts(
    domPie,
    domBar,
    correctCount,
    incorrectCount,
    timesArr,
    isCorrectArr
  ) {
    if (pieChart) pieChart.destroy();
    const ctxPie = domPie.getContext("2d");
    pieChart = new Chart(ctxPie, {
      type: "pie",
      data: {
        labels: ["Correct", "Incorrect"],
        datasets: [
          {
            data: [correctCount, incorrectCount],
            backgroundColor: ["rgba(34,197,94,0.8)", "rgba(239,68,68,0.8)"],
          },
        ],
      },
      options: {
        plugins: { legend: { position: "bottom", labels: { color: "#fff" } } },
      },
    });

    if (barChart) barChart.destroy();
    const ctxBar = domBar.getContext("2d");
    barChart = new Chart(ctxBar, {
      type: "bar",
      data: {
        labels: timesArr.map((_, i) => "Q" + (i + 1)),
        datasets: [
          {
            label: "Time (s)",
            data: timesArr,
            backgroundColor: isCorrectArr.map((ok) =>
              ok ? "rgba(34,197,94,0.8)" : "rgba(239,68,68,0.8)"
            ),
          },
        ],
      },
      options: {
        scales: {
          y: { beginAtZero: true, ticks: { color: "#fff" } },
          x: { ticks: { color: "#fff" } },
        },
        plugins: { legend: { display: false } },
      },
    });
  }

  function computeResults(questions, userAnswers) {
    const total = questions.length;
    let correct = 0,
      incorrect = 0,
      unanswered = 0;
    let rows = [];
    for (let i = 0; i < total; i++) {
      const q = questions[i];
      const ua = userAnswers[i] || { selectedIndex: null, timeSpent: 0 };
      if (ua.selectedIndex === null || ua.selectedIndex === undefined)
        unanswered++;
      else if (ua.selectedIndex === q.correct) correct++;
      else incorrect++;
      rows.push({
        idx: i + 1,
        question: q.question,
        your: ua.selectedIndex == null ? "-" : q.options[ua.selectedIndex],
        correct: q.options[q.correct],
        time: ua.timeSpent || 0,
        isCorrect: ua.selectedIndex === q.correct,
      });
    }
    const percent = total > 0 ? Math.round((correct / total) * 100) : 0;
    return { total, correct, incorrect, unanswered, percent, rows };
  }

  global.QuizResults = { renderCharts, computeResults };
})(window);
