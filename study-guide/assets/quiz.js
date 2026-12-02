/* "Think it through" exercises: tap an option, get instant feedback + explanation. */
(function () {
  "use strict";
  function init() {
    document.querySelectorAll(".think").forEach((sec) => {
      const qs = [...sec.querySelectorAll(".quiz")];
      const score = sec.querySelector(".qz-score");
      let right = 0, done = 0;
      const update = () => {
        if (!score) return;
        let t = `Score: ${right} / ${qs.length}`;
        if (done === qs.length) t += right === qs.length ? " · Perfect!" : " · Read the explanations, then try again";
        score.textContent = t;
      };
      qs.forEach((q) => {
        const ans = +q.dataset.answer;
        const btns = [...q.querySelectorAll(".qz-opts button")];
        const fb = q.querySelector(".qz-fb"), verdict = fb.querySelector(".qz-verdict");
        btns.forEach((b, i) => {
          b.onclick = () => {
            if (q.classList.contains("done")) return;
            q.classList.add("done"); done++;
            btns.forEach((x, j) => { x.disabled = true; if (j === ans) x.classList.add("right"); });
            if (i === ans) { right++; fb.dataset.state = "good"; verdict.textContent = "✓ Correct!"; }
            else { b.classList.add("wrong"); fb.dataset.state = "bad"; verdict.textContent = "✗ Not quite. The right answer is in green."; }
            fb.hidden = false;
            update();
          };
        });
      });
      const reset = sec.querySelector(".qz-reset");
      if (reset) reset.onclick = () => {
        right = 0; done = 0;
        qs.forEach((q) => {
          q.classList.remove("done");
          q.querySelectorAll(".qz-opts button").forEach((b) => { b.disabled = false; b.classList.remove("right", "wrong"); });
          q.querySelector(".qz-fb").hidden = true;
        });
        update();
      };
      update();
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
/* Show All / Hide All solutions for the lecture-notes sections. */
(function () {
  function init() {
    document.querySelectorAll(".notes-bar").forEach((bar) => {
      const sec = bar.closest("section") || document;
      const [show, hide] = bar.querySelectorAll("button");
      show.onclick = () => sec.querySelectorAll("details.sol").forEach((d) => (d.open = true));
      hide.onclick = () => sec.querySelectorAll("details.sol").forEach((d) => (d.open = false));
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
/* Print only the paper-exercise problems (with writing space, no solutions). */
(function () {
  function init() {
    document.querySelectorAll(".print-btn").forEach((b) => {
      b.onclick = () => {
        document.body.classList.add("print-paper");
        const done = () => { document.body.classList.remove("print-paper"); window.removeEventListener("afterprint", done); };
        window.addEventListener("afterprint", done);
        window.print();
      };
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
