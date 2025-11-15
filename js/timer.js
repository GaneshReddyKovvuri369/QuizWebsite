// js/timer.js
(function (global) {
  let interval = null;
  let startTS = 0;
  let seconds = 0;
  let onTick = null;
  let onEnd = null;

  function start(sec, tickCb, endCb) {
    stop();
    seconds = Math.max(1, Math.floor(sec));
    startTS = Date.now();
    onTick = tickCb;
    onEnd = endCb;
    if (typeof onTick === "function") onTick(seconds, seconds);
    interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTS) / 1000);
      const remaining = Math.max(0, seconds - elapsed);
      if (typeof onTick === "function") onTick(remaining, seconds);
      if (remaining <= 0) {
        stop();
        if (typeof onEnd === "function") onEnd();
      }
    }, 250);
  }

  function stop() {
    if (interval) {
      clearInterval(interval);
      interval = null;
    }
  }

  function elapsedSeconds() {
    if (!startTS) return 0;
    return Math.round(((Date.now() - startTS) / 1000) * 100) / 100;
  }

  global.QuizTimer = { start, stop, elapsedSeconds };
})(window);
