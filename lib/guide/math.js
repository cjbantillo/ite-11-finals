// @ts-nocheck
/* Tiny offline math renderer + page behaviour for the ITE 11 study guide.
   Write math in the HTML as $...$ (inline) or $$...$$ (display).
   Supported: \frac{a}{b}  \sqrt{x}  \sqrt[n]{x}  x^{2}  x_{1}  \lim_{x\to a}
              \mat{1,2;3,4}  \aug{1,2,5;3,4,6}  \det{a,b;c,d}  \pmat{...}
              \cases{x \if x\ge 0; -x \if x\lt 0}   \text{words}  \hl{highlight}
              symbols: \pm \to \infty \ne \le \ge \lt \gt \cdot \circ \times \Rightarrow \leftrightarrow \Delta \pi
              multi-line display: lines split with \\ and aligned at & */
  const SYM = {
    pm: ["±", "bin"], mp: ["∓", "bin"], cdot: ["·", "bin"], times: ["×", "bin"], div: ["÷", "bin"], circ: ["∘", "atom"],
    to: ["→", "rel"], infty: ["∞", "atom"], ne: ["≠", "rel"], neq: ["≠", "rel"], le: ["≤", "rel"], ge: ["≥", "rel"],
    lt: ["&lt;", "rel"], gt: ["&gt;", "rel"], approx: ["≈", "rel"], Rightarrow: ["⇒", "rel"], implies: ["⇒", "rel"],
    leftrightarrow: ["↔", "rel"], rightarrow: ["→", "rel"], Delta: ["Δ", "atom"], pi: ["π", "atom"], dots: ["…", "atom"], ldots: ["…", "atom"],
    cdots: ["⋯", "atom"], prime: ["′", "atom"], "{": ["{", "open"], "}": ["}", "atom"], ",": ['<span class="th"></span>', "sp"],
    quad: ['<span class="qd"></span>', "sp"], qquad: ['<span class="qd"></span><span class="qd"></span>', "sp"], " ": ["&nbsp;", "sp"], "|": ["|", "atom"], deg: ["°", "atom"], checkmark: ["✓", "atom"]
  };
  const esc = (c) => c.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  function splitTop(s, sep) {
    const out = []; let d = 0, cur = "";
    for (let k = 0; k < s.length; k++) {
      if (d === 0 && s.startsWith(sep, k)) { out.push(cur); cur = ""; k += sep.length - 1; continue; }
      const ch = s[k];
      if (ch === "\\") { cur += ch + (s[k + 1] || ""); k++; continue; }
      if (ch === "{") d++; else if (ch === "}") d--;
      cur += ch;
    }
    out.push(cur);
    return out;
  }

  function matrix(src, kind) {
    const rows = splitTop(src, ";").map((r) => splitTop(r, ","));
    const body = rows.map((cells) => "<tr>" + cells.map((c, j) =>
      `<td${kind === "aug" && j === cells.length - 1 ? ' class="ag"' : ""}>${parse(c.trim())}</td>`).join("") + "</tr>").join("");
    return `<span class="mx ${kind}"><table class="mt">${body}</table></span>`;
  }

  function cases(src) {
    const rows = splitTop(src, ";");
    const body = rows.map((r) => {
      const [e, c] = splitTop(r, "\\if");
      return `<tr><td>${parse(e.trim())}</td><td class="cc">${c != null ? '<span class="tx">if </span>' + parse(c.trim()) : ""}</td></tr>`;
    }).join("");
    return `<span class="cs"><span class="cb" style="font-size:${(0.85 + rows.length * 0.95).toFixed(2)}em">{</span><table class="ct">${body}</table></span>`;
  }

  function parse(s) {
    let i = 0, out = "", last = "start";
    const n = s.length;
    const skip = () => { while (i < n && /\s/.test(s[i])) i++; };
    function group() {
      skip();
      if (i >= n) return "";
      if (s[i] === "{") {
        let d = 0; const st = i;
        while (i < n) {
          if (s[i] === "\\") { i += 2; continue; }
          if (s[i] === "{") d++;
          else if (s[i] === "}") { d--; if (d === 0) { i++; return s.slice(st + 1, i - 1); } }
          i++;
        }
        return s.slice(st + 1);
      }
      if (s[i] === "\\") { const m = /^\\([a-zA-Z]+|.)/.exec(s.slice(i)); i += m[0].length; return m[0]; }
      return s[i++];
    }
    function opt() {
      if (s[i] === "[") { const e = s.indexOf("]", i); const r = s.slice(i + 1, e); i = e + 1; return r; }
      return null;
    }
    const emit = (h, t) => { out += h; last = t; };
    while (i < n) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === "\\") {
        const m = /^\\([a-zA-Z]+|.)/.exec(s.slice(i)); i += m[0].length;
        const cmd = m[1];
        switch (cmd) {
          case "frac": { const a = group(), b = group(); emit(`<span class="fr"><span class="nu">${parse(a)}</span><span class="de">${parse(b)}</span></span>`, "atom"); break; }
          case "sqrt": { const k = opt(); const a = group(); emit(`<span class="sq">${k ? `<sup class="ix">${parse(k)}</sup>` : ""}<span class="rs">√</span><span class="ra">${parse(a)}</span></span>`, "atom"); break; }
          case "lim": { skip(); let sub = ""; if (s[i] === "_") { i++; sub = parse(group()); } emit(`<span class="lim"><span>lim</span><span class="lu">${sub}</span></span>`, "op"); break; }
          case "text": emit(`<span class="tx">${esc(group())}</span>`, "atom"); break;
          case "hl": emit(`<span class="hl">${parse(group())}</span>`, "atom"); break;
          case "mat": case "aug": case "det": case "pmat": skip(); if (cmd === "det" && s[i] !== "{") { emit('<span class="tx">det</span>', "atom"); break; } emit(matrix(group(), cmd), "atom"); break;
          case "cases": emit(cases(group()), "atom"); break;
          case "left": case "right": break;
          default:
            if (SYM[cmd]) { const [v, t] = SYM[cmd]; emit(t === "rel" ? `<span class="rel">${v}</span>` : t === "bin" ? `<span class="bin">${v}</span>` : v, t); }
            else emit(esc(cmd), "atom");
        }
        continue;
      }
      if (c === "^" || c === "_") { i++; const g = group(); emit(c === "^" ? `<sup>${parse(g)}</sup>` : `<sub>${parse(g)}</sub>`, "atom"); continue; }
      if (c === "{") { const g = group(); emit(parse(g), "atom"); continue; }
      if (/[a-zA-Z]/.test(c)) { i++; emit(`<i>${c}</i>`, "atom"); continue; }
      if (c === "-" || c === "+") {
        i++; const sym = c === "-" ? "−" : "+";
        if (["start", "rel", "open", "bin", "op", "un"].includes(last)) emit(sym, "un");
        else emit(`<span class="bin">${sym}</span>`, "bin");
        continue;
      }
      if (c === "=" || c === "<" || c === ">") { i++; emit(`<span class="rel">${esc(c)}</span>`, "rel"); continue; }
      if (c === "(" || c === "[") { i++; emit(c, "open"); continue; }
      if (c === ",") { i++; emit(',<span class="th"></span>', "rel"); continue; }
      if (c === "'") { i++; emit('<span style="margin:0 .08em 0 .12em">′</span>', "atom"); continue; }
      if (c === "~") { i++; emit("&nbsp;", "sp"); continue; }
      i++; emit(esc(c), "atom");
    }
    return out;
  }

  function display(src) {
    const lines = splitTop(src.trim(), "\\\\").map((l) => l.trim()).filter((l) => l.length);
    const aligned = lines.some((l) => splitTop(l, "&").length > 1);
    if (lines.length === 1 && !aligned) return `<span class="md">${parse(lines[0])}</span>`;
    const rows = lines.map((l) => {
      const parts = splitTop(l, "&");
      if (parts.length > 1) return `<span class="mrow"><span class="mc l">${parse(parts[0])}</span><span class="mc r">${parse(parts.slice(1).join(""))}</span></span>`;
      return aligned ? `<span class="mrow"><span class="mc l"></span><span class="mc r">${parse(l)}</span></span>`
        : `<span class="mrow"><span class="mc c">${parse(l)}</span></span>`;
    }).join("");
    return `<span class="md"><span class="ml">${rows}</span></span>`;
  }

  const inline = (src) => `<span class="m">${parse(src)}</span>`;

  function renderIn(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(nd) {
        if (!nd.nodeValue.includes("$")) return NodeFilter.FILTER_REJECT;
        return nd.parentElement && nd.parentElement.closest("script,style,textarea") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      }
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const t of nodes) {
      const v = t.nodeValue;
      const re = /\$\$([\s\S]+?)\$\$|\$([^$]+?)\$/g;
      let html = "", lastIdx = 0, m;
      while ((m = re.exec(v))) {
        html += esc(v.slice(lastIdx, m.index));
        html += m[1] != null ? display(m[1]) : inline(m[2]);
        lastIdx = re.lastIndex;
      }
      html += esc(v.slice(lastIdx));
      const holder = document.createElement("span");
      holder.innerHTML = html;
      t.replaceWith(...holder.childNodes);
    }
  }

  export { parse, display, inline, renderIn };

  /* ---------- page behaviour ---------- */
  function stepThrough(root) {
    root.querySelectorAll(".example").forEach((ex) => {
      const steps = [...ex.querySelectorAll(":scope > .steps > li")];
      if (steps.length < 2) return;
      let k = 1;
      const bar = document.createElement("div");
      bar.className = "ex-ctrl";
      bar.innerHTML = '<button class="btn sm next" type="button">Next step →</button><button class="btn ghost sm all" type="button">Show all</button><button class="btn ghost sm reset" type="button">Start over</button><span class="count"></span>';
      ex.appendChild(bar);
      const [next, all, reset] = bar.querySelectorAll("button");
      const count = bar.querySelector(".count");
      const update = () => {
        steps.forEach((s, j) => { s.hidden = j >= k; });
        next.disabled = k >= steps.length;
        all.disabled = k >= steps.length;
        count.textContent = `Step ${k} of ${steps.length}`;
      };
      next.onclick = () => { k = Math.min(steps.length, k + 1); update(); };
      all.onclick = () => { k = steps.length; update(); };
      reset.onclick = () => { k = 1; update(); };
      update();
    });
  }

  function practiceTools(root) {
    root.querySelectorAll(".practice").forEach((box) => {
      const tools = document.createElement("div");
      tools.className = "pp-tools";
      tools.innerHTML = '<button class="btn ghost sm" type="button">Reveal all answers</button><button class="btn ghost sm" type="button">Hide all</button>';
      box.before(tools);
      const [openAll, closeAll] = tools.querySelectorAll("button");
      openAll.onclick = () => box.querySelectorAll("details").forEach((d) => (d.open = true));
      closeAll.onclick = () => box.querySelectorAll("details").forEach((d) => (d.open = false));
    });
  }

  function tocSpy(root) {
    const links = [...root.querySelectorAll(".toc a[href^='#']")];
    if (!links.length || !("IntersectionObserver" in window)) return;
    const map = new Map(links.map((a) => [a.getAttribute("href").slice(1), a]));
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          links.forEach((a) => a.classList.remove("active"));
          const a = map.get(e.target.id);
          if (a) a.classList.add("active");
        }
      });
    }, { rootMargin: "-30% 0px -60% 0px" });
    map.forEach((_, id) => { const el = document.getElementById(id); if (el) obs.observe(el); });
    return () => obs.disconnect();
  }


/* Run once on a freshly rendered topic page. Returns a cleanup function. */
export function enhanceTopic(root) {
  renderIn(root);
  stepThrough(root);
  practiceTools(root);
  return tocSpy(root) || (() => {});
}
