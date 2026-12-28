(() => {
  if (globalThis.__makeNotesLoaded) return;
  globalThis.__makeNotesLoaded = true;

  // If ChatGPT changes its page and notes stop working, fix these first.
  // The first four match the page as of December 2026; the rest are older layouts.
  const SEL = {
    exchange: "[data-turn-key]", // one prompt with its answer
    promptBox: "[data-accepted-prompt-id]",
    bubble: "[data-user-message-bubble]",
    body: "[data-response-body]",
    turn: '[data-testid^="conversation-turn-"], [data-turn-id], [data-turn]',
    message: "[data-message-author-role], [data-message-id]",
    answer: ".markdown",
    userText: ".whitespace-pre-wrap",
    streaming: '[data-testid="stop-button"]',
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------- Clean copy of the page's HTML (allowlist) ----------
  const HTML_TAGS = new Set(
    "p br hr h1 h2 h3 h4 h5 h6 ul ol li strong b em i u s del sub sup mark blockquote table thead tbody tfoot tr th td div span code kbd a details summary".split(" ")
  );
  const MATH_TAGS = new Set(
    "math semantics mrow mi mn mo ms mtext mspace msup msub msubsup mfrac msqrt mroot mover munder munderover mtable mtr mtd mstyle mpadded mphantom menclose mmultiscripts mprescripts".split(" ")
  );
  const MATH_ATTRS = new Set(
    "display mathvariant stretchy fence separator lspace rspace width height depth voffset minsize maxsize linethickness displaystyle scriptlevel columnalign rowspacing columnspacing accent accentunder movablelimits symmetric notation columnlines rowlines".split(" ")
  );
  const DROP = "script,style,button,svg,iframe,input,textarea,select,noscript,.sr-only";
  const MATHML = "http://www.w3.org/1998/Math/MathML";

  function cleanMath(node) {
    if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.data);
    if (node.nodeType !== Node.ELEMENT_NODE) return null;
    const tag = node.localName;
    if (!MATH_TAGS.has(tag)) return null; // also drops <annotation>
    const el = document.createElementNS(MATHML, tag);
    for (const a of node.attributes) if (MATH_ATTRS.has(a.name)) el.setAttribute(a.name, a.value);
    for (const c of node.childNodes) {
      const k = cleanMath(c);
      if (k) el.append(k);
    }
    return el;
  }

  function cleanCode(pre) {
    const out = document.createElement("pre");
    const code = document.createElement("code");
    const src = pre.querySelector("code");
    const cm = pre.querySelector(".cm-content");
    const copy = (from, to) => {
      for (const c of from.childNodes) {
        if (c.nodeType === Node.TEXT_NODE) to.append(c.data);
        else if (c.nodeType !== Node.ELEMENT_NODE) continue;
        else if (c.localName === "br") to.append("\n");
        else {
          const hl = [...c.classList].map((x) => x.replace(/^text-codex-syntax-/, "hljs-")).filter((x) => x.startsWith("hljs-"));
          if (hl.length) {
            const s = document.createElement("span");
            s.className = hl.join(" ");
            copy(c, s);
            to.append(s);
          } else copy(c, to);
        }
      }
    };
    if (cm) {
      const lines = cm.querySelectorAll(".cm-line");
      if (lines.length) code.textContent = [...lines].map((l) => l.textContent).join("\n");
      else copy(cm, code);
    } else copy(src || pre, code);
    const lang = src?.className.match(/language-([\w+#.-]+)/)?.[1] || pre.closest("[data-language]")?.dataset.language;
    if (lang) out.dataset.lang = lang;
    out.append(code);
    return out;
  }

  const cleanInto = (from, to) => cleanNodes((from.shadowRoot || from).childNodes, to);

  function cleanNodes(nodes, to) {
    for (const node of nodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        const p = node.parentElement;
        if (node.data.trim() && node.data.includes("\n") && p && /^pre/.test(getComputedStyle(p).whiteSpace)) {
          node.data.split("\n").forEach((line, i) => to.append(...(i ? [document.createElement("br"), line] : [line])));
        } else to.append(node.data);
        continue;
      }
      if (node.nodeType !== Node.ELEMENT_NODE || node.matches(DROP)) continue;

      if (node.matches("[data-code-block]") && node.querySelector("pre")) {
        to.append(cleanCode(node.querySelector("pre"))); // without its toolbar
        continue;
      }
      if (node.matches(".katex-display")) {
        const math = node.querySelector("math");
        const div = document.createElement("div");
        div.className = "math-block";
        const m = math && cleanMath(math);
        if (m) m.setAttribute("display", "block");
        div.append(m || node.textContent);
        to.append(div);
        continue;
      }
      if (node.matches(".katex")) {
        const math = node.querySelector("math");
        to.append((math && cleanMath(math)) || node.textContent);
        continue;
      }
      const tag = node.localName;
      if (tag === "pre") {
        to.append(cleanCode(node));
        continue;
      }
      if (tag === "img") {
        const img = document.createElement("img");
        img.dataset.src = node.currentSrc || node.src;
        img.alt = node.alt || "";
        to.append(img);
        continue;
      }
      if (!HTML_TAGS.has(tag)) {
        cleanInto(node, to);
        continue;
      }
      const el = document.createElement(tag);
      if (tag === "a" && /^(https?|mailto):/i.test(node.href)) el.href = node.href;
      if (tag === "ol" && node.hasAttribute("start")) el.setAttribute("start", node.getAttribute("start"));
      if (tag === "details") el.open = true;
      if (tag === "th" || tag === "td") {
        for (const a of ["colspan", "rowspan"]) if (node.hasAttribute(a)) el.setAttribute(a, node.getAttribute(a));
        const align = node.style.textAlign || node.getAttribute("align");
        if (/^(left|right|center)$/.test(align || "")) el.setAttribute("align", align);
      }
      cleanInto(node, el);
      to.append(el);
    }
  }

  // ---------- Images are embedded so the notes work offline ----------
  const imageCache = new Map();
  function imageData(src) {
    if (!imageCache.has(src)) {
      imageCache.set(src, (async () => {
        try {
          const r = await fetch(src);
          if (!r.ok) return null;
          const blob = await r.blob();
          if (!blob.type.startsWith("image/")) return null;
          return await new Promise((res, rej) => {
            const f = new FileReader();
            f.onload = () => res(f.result);
            f.onerror = rej;
            f.readAsDataURL(blob);
          });
        } catch {
          // Picture from another site: the page may not read it, the background worker may.
          return /^https:/.test(src) ? await chrome.runtime.sendMessage({ type: "get-image", src }).catch(() => null) : null;
        }
      })());
    }
    return imageCache.get(src);
  }

  async function embedImages(root) {
    let failed = 0;
    for (const img of root.querySelectorAll("img")) {
      const data = await imageData(img.dataset.src);
      if (data) {
        img.src = data;
        delete img.dataset.src;
      } else if (/^https:/.test(img.dataset.src)) {
        img.src = img.dataset.src; // last resort: the notes page loads it from the web
        img.referrerPolicy = "no-referrer";
        delete img.dataset.src;
      } else {
        failed++;
        const s = document.createElement("em");
        s.textContent = `[Image could not be saved${img.alt ? ": " + img.alt : ""}]`;
        img.replaceWith(s);
      }
    }
    return failed;
  }

  // ---------- Finding messages ----------
  // Prompts are the anchors. Whatever sits between two prompts is the answer,
  // so answers are found even when ChatGPT renames its answer markup.
  const MARK = `${SEL.turn}, ${SEL.message}`;
  const NOISE = "form, #prompt-textarea, header, nav, footer, aside, dialog, #make-notes-host";

  const isBigImage = (img) => {
    const w = img.width || img.naturalWidth; // size on screen first
    return Boolean(img.currentSrc || img.src) && (w === 0 || w >= 100);
  };
  // ChatGPT can keep a previously opened chat in the page, hidden.
  const isShown = (el) => el.getClientRects().length > 0 || [...el.children].some((c) => c.getClientRects().length > 0);

  const outermost = (list) => {
    const all = [...list];
    const set = new Set(all);
    return all.filter((el) => {
      for (let p = el.parentElement; p; p = p.parentElement) if (set.has(p)) return false;
      return true;
    });
  };

  const markKey = (el) =>
    (/^conversation-turn-/.test(el.dataset.testid || "") && el.dataset.testid) || el.dataset.turnId || el.dataset.messageId || null;

  const pageRoot = () => document.querySelector("main") || document.body;

  function findPrompts(root) {
    const byRole = [...root.querySelectorAll('[data-message-author-role="user"]')].filter(isShown);
    if (byRole.length) return outermost(byRole);
    const byTurn = [...root.querySelectorAll('[data-turn="user"]')].filter(isShown);
    if (byTurn.length && !byTurn.some((t) => t.querySelector(SEL.answer))) return outermost(byTurn);
    return outermost(root.querySelectorAll(SEL.userText)).filter(
      (e) => isShown(e) && !e.closest(`${SEL.answer}, [data-message-author-role="assistant"], [data-turn="assistant"], pre, ${NOISE}`)
    );
  }

  function readPrompt(el) {
    const out = document.createElement("div");
    const bubble = el.querySelector(SEL.bubble);
    const parts = el.matches(SEL.userText) ? [el] : outermost(el.querySelectorAll(SEL.userText));
    const text = (parts.length ? parts.map((p) => p.innerText).join("\n") : (bubble || el).innerText).trim();
    if (text) {
      const div = document.createElement("div");
      div.textContent = text;
      out.append(div);
    }
    cleanNodes([...el.querySelectorAll("img")].filter(isBigImage), out);
    return out;
  }

  function readAnswer(els) {
    const out = document.createElement("div");
    for (const el of els) {
      const known = el.matches(SEL.answer) ? [el] : outermost(el.querySelectorAll(SEL.answer));
      const div = document.createElement("div");
      if (known.some((k) => k.textContent.trim())) {
        for (const k of known) cleanInto(k, div);
        const seen = new Set([...div.querySelectorAll("img")].map((i) => i.dataset.src));
        for (const img of el.querySelectorAll("img")) {
          const src = img.currentSrc || img.src;
          if (seen.has(src) || !isBigImage(img) || img.closest(SEL.answer)) continue;
          seen.add(src);
          cleanNodes([img], div);
        }
      } else {
        cleanNodes([el], div);
        const seen = new Set(); // the page stacks copies of a generated image
        for (const img of div.querySelectorAll("img")) {
          if (seen.has(img.dataset.src)) img.remove();
          seen.add(img.dataset.src);
        }
      }
      if (div.textContent.trim() || div.querySelector("img")) out.append(div);
    }
    return out;
  }

  // Prompts without an id of their own: same element = same prompt. If the page rebuilt the
  // element, match on content, but only when the old one is gone ("next" can be asked twice).
  function makeIdentity() {
    const ids = new WeakMap();
    const known = [];
    return (el, sig) => {
      if (!ids.has(el)) {
        let k = known.find((x) => x.sig === sig && !x.el.isConnected);
        if (k) k.el = el;
        else known.push((k = { el, sig, id: `prompt-${known.length + 1}` }));
        ids.set(el, k);
      }
      const k = ids.get(el);
      k.sig = sig;
      return k.id;
    };
  }

  // Current layout: every exchange has its own key, even while its content is unloaded.
  function listExchanges(root) {
    const items = [];
    for (const turn of outermost(root.querySelectorAll(SEL.exchange)).filter(isShown)) {
      const key = turn.dataset.turnKey;
      const prompt = turn.querySelector(SEL.promptBox) || turn.querySelector(SEL.bubble);
      const bodies = outermost(turn.querySelectorAll(SEL.body));
      const user = { key, role: "user", els: [prompt || turn], blank: !prompt && !bodies.length, noPrompt: !prompt };
      items.push(user);
      if (bodies.length) items.push({ key: key + ":answer", role: "assistant", els: bodies, of: user });
      else user.blank = true; // the answer is still being drawn
    }
    return items;
  }

  // Messages currently in the page, top to bottom: { key, role, els }.
  function listItems(identity) {
    const root = pageRoot();
    if (root.querySelector(SEL.exchange)) return listExchanges(root);
    const prompts = new Set(findPrompts(root));
    const raw = [];
    const visit = (el) => {
      if (prompts.has(el)) return raw.push({ role: "user", els: [el] });
      if (el.matches(NOISE) || el.matches("script, style")) return;
      const holdsPrompt = [...prompts].some((p) => el.contains(p));
      if (!holdsPrompt && el.matches(MARK)) {
        return isShown(el) && raw.push({ role: el.dataset.turn || el.dataset.messageAuthorRole || "assistant", els: [el], key: markKey(el) });
      }
      if (holdsPrompt || el.querySelector(`${MARK}, ${NOISE}`)) return [...el.children].forEach(visit);
      if (!isShown(el) || /fixed|sticky/.test(getComputedStyle(el).position)) return;
      const text = el.textContent.trim();
      if (text.length < 200 && /ChatGPT can make mistakes/i.test(text)) return;
      if (text || el.matches("img") || el.querySelector("img")) raw.push({ role: "assistant", els: [el] });
    };
    visit(root);

    const items = [];
    let open = null; // the prompt that unlabelled content belongs to
    for (const r of raw) {
      if (r.role === "user" && prompts.has(r.els[0])) {
        const p = r.els[0];
        for (let e = p; e && e !== root; e = e.parentElement) {
          if ([...prompts].some((q) => q !== p && e.contains(q))) break;
          r.key = (e.matches(MARK) && markKey(e)) || r.key;
        }
        items.push(r);
        open = r;
      } else if (r.key) {
        items.push(r);
        open = r.els[0].textContent.trim() ? r : null; // an unloaded message: don't guess past it
      } else if (open?.role === "user") {
        if (!open.answer) items.push((open.answer = { role: "assistant", els: [], of: open }));
        open.answer.els.push(...r.els);
      } else if (!items.length && r.els[0].querySelector(SEL.answer)) {
        items.push({ ...r, key: "intro" });
      }
    }
    for (const it of items) {
      if (it.role === "user" && !it.key) {
        const next = items[items.indexOf(it) + 1];
        const head = next?.role === "assistant" ? next.els.map((e) => e.textContent).join("").slice(0, 300) : "";
        it.key = identity(it.els[0], it.els[0].textContent + "|" + head);
      }
    }
    for (const it of items) if (it.of) it.key = it.of.key + ":answer";
    return items.filter((it) => it.key);
  }

  function scrollerOf(el) {
    for (let p = el.parentElement; p; p = p.parentElement) {
      if (p.scrollHeight > p.clientHeight + 10 && /auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
    }
    return document.scrollingElement;
  }

  // Page structure for fixing problems later: tag, class and attribute names. No text, no links.
  function skeleton(root) {
    const lines = [];
    const walk = (e, depth) => {
      if (lines.length >= 150 || depth > 30 || e.matches("svg, script, style")) return;
      const d = [...e.attributes].map((a) => a.name).filter((n) => /^(data-|role$)/.test(n));
      const own = [...e.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).reduce((s, n) => s + n.data.trim().length, 0);
      const extra = [
        own && `text:${own}`,
        e.localName === "img" && `${e.width}x${e.height} ${(e.currentSrc || e.src).split(":")[0]}`,
        e.shadowRoot && "SHADOW",
        !isShown(e) && "hidden",
      ].filter(Boolean).join(" ");
      lines.push(`${" ".repeat(depth)}${e.localName} .${(e.getAttribute("class") || "").slice(0, 60)} [${d}] ${extra}`);
      [...e.children].slice(0, 12).forEach((c) => walk(c, depth + 1));
    };
    walk(root, 0);
    return lines.join("\n");
  }

  // The smallest part of the page holding the first two prompts, and so the first answer.
  function promptArea() {
    const p = findPrompts(pageRoot());
    let e = p[0]?.parentElement;
    while (e && p[1] && !e.contains(p[1])) e = e.parentElement;
    return p[1] && e ? e : pageRoot();
  }

  async function collect(onProgress) {
    const path = location.pathname;
    const identity = makeIdentity();
    const found = new Map();
    const seen = new Map(); // key -> role
    const line = []; // keys in reading order
    // Unloaded messages come and go, so place new ones next to their neighbours.
    const place = (keys) => {
      keys.forEach((k, i) => {
        if (line.includes(k)) return;
        const prev = i ? line.indexOf(keys[i - 1]) : -1;
        const next = keys.slice(i + 1).find((x) => line.includes(x));
        if (prev >= 0) line.splice(prev + 1, 0, k);
        else if (next) line.splice(line.indexOf(next), 0, k);
        else line.push(k);
      });
    };
    let failedImages = 0;

    const grab = async () => {
      if (location.pathname !== path) throw new Error("The chat was switched while reading it.");
      const items = listItems(identity);
      place(items.filter((it) => !it.of).map((it) => it.key));
      for (const it of items) {
        if (it.noPrompt) {
          if (!seen.has(it.key)) seen.set(it.key, "user");
          continue;
        }
        const out = it.role === "user" ? readPrompt(it.els[0]) : readAnswer(it.els);
        const size = out.textContent.trim().length + out.querySelectorAll("img").length * 1000;
        if (!size && it.of) continue; // only buttons under the prompt, not an answer
        if (!seen.has(it.key)) seen.set(it.key, it.role);
        const old = found.get(it.key);
        if (!size || (old?.size ?? 0) >= size) continue;
        const missed = await embedImages(out);
        failedImages += missed - (old?.missed ?? 0);
        found.set(it.key, { role: it.role, html: out.innerHTML, size, missed });
      }
      onProgress(found.size);
    };

    let first;
    for (let i = 0; i < 50 && !(first = listItems(identity)[0]); i++) await sleep(200); // chat may still be loading
    if (!first) return null;
    const sc = scrollerOf(first.els[0]);
    const startPos = sc.scrollTop;
    const go = (y) => sc.scrollTo({ top: y, behavior: "instant" });

    // The browser stops drawing a tab that is hidden or starved. Scrolling on would skip
    // messages, so wait for real frames, and fail loudly if they never come.
    const frames = async () => {
      let drawn = false;
      requestAnimationFrame(() => requestAnimationFrame(() => (drawn = true)));
      const start = Date.now();
      while (!drawn) {
        await sleep(20);
        const waited = Date.now() - start;
        if (waited > 1000) onProgress(null);
        if (waited > 120000) throw new Error("This tab was in the background for too long. Keep it open while notes are being made.");
      }
    };
    const onScreen = (it) => it.els.some((t) => {
      const r = (t.closest(SEL.exchange) || t).getBoundingClientRect();
      return r.height > 0 && r.bottom > 0 && r.top < innerHeight;
    });

    // Wait until everything on screen has actually been drawn (slow laptops need longer).
    const gaveUp = new Set();
    let gaps = 0;
    let blankScreen = false;
    let resumed = false; // messages came back after an empty screen
    const settle = async () => {
      await frames();
      // An empty screen is normal below the last message, but not between messages.
      const until = Date.now() + 1500;
      while (!listItems(identity).some(onScreen) && Date.now() < until) await sleep(50);
      const empty = !listItems(identity).some(onScreen);
      if (!empty && blankScreen) resumed = true;
      blankScreen = empty;
      const blank = () =>
        listItems(identity).filter((it) => !gaveUp.has(it.key) && it.els.some((t) => {
          if (it.blank) {
            const box = (t.closest(SEL.exchange) || t).getBoundingClientRect();
            return box.bottom > 0 && box.top < innerHeight && box.height > 0;
          }
          const r = t.getBoundingClientRect();
          return r.bottom > 0 && r.top < innerHeight && r.height > 0 &&
            ((!t.textContent.trim() && !t.matches("img") && !t.querySelector("img")) || [...t.querySelectorAll("img")].some((i) => !i.complete));
        }));
      const end = Date.now() + 3000;
      let left;
      do {
        await sleep(80);
        left = blank();
      } while (left.length && Date.now() < end);
      left.forEach((it) => gaveUp.add(it.key));
    };

    // Go to the very top; older messages may load as we get there.
    for (let stable = 0, last = -1; stable < 3; ) {
      go(0);
      await frames();
      await sleep(200);
      stable = sc.scrollHeight === last && sc.scrollTop < 5 ? stable + 1 : 0;
      last = sc.scrollHeight;
    }
    // Walk down one screen at a time so every message is on the page at least once.
    await settle();
    let lastGood = sc.scrollTop;
    let retries = 5;
    for (;;) {
      if (resumed) {
        // Whatever we scrolled past while the screen was empty was not read: go back for it.
        resumed = false;
        if (retries-- > 0) {
          go(lastGood);
          await settle();
          resumed = false;
        } else gaps++;
      }
      await grab();
      if (!blankScreen) lastGood = sc.scrollTop;
      const before = sc.scrollTop;
      const anchor = listItems(identity).filter((it) => !it.of && onScreen(it)).pop();
      const lost = () => anchor?.els[0].closest(SEL.exchange) && !listItems(identity).some((it) => it.key === anchor.key);
      go(before + sc.clientHeight * 0.75);
      await settle();
      // The last message we saw must still be in the page; if not, we jumped too far.
      for (const part of [0.4, 0.2]) {
        if (!lost()) break;
        go(before + sc.clientHeight * part);
        await settle();
      }
      if (lost()) gaps++;
      if (sc.scrollTop <= before + 1) {
        await sleep(300);
        await grab();
        go(sc.scrollHeight);
        await settle();
        if (sc.scrollTop <= before + 1 && !resumed) break;
      }
    }

    const num = (k) => Number(k.match(/^conversation-turn-(\d+)/)?.[1] ?? NaN);
    const isAnswer = (k) => k.endsWith(":answer");
    const order = line.filter((k) => seen.has(k) && !isAnswer(k));
    if (order.every((k) => !Number.isNaN(num(k)))) order.sort((a, b) => num(a) - num(b));
    // An unlabelled answer always goes right after its own prompt.
    const keys = order.flatMap((k) => (seen.has(k + ":answer") ? [k, k + ":answer"] : [k]));
    const roles = keys.map((k) => found.get(k)?.role || seen.get(k));
    const missing = keys.filter((k) => !found.has(k)).length;
    const unanswered = roles.filter((r, i) => r === "user" && roles[i + 1] !== "assistant").length;
    const report = missing || unanswered || gaps ? `${pageReport()}\nmessages: ${keys.length}, missing: ${missing}, unanswered: ${unanswered}, gaps: ${gaps}, order: ${roles.map((r, i) => (found.has(keys[i]) ? r[0] : "-")).join("")}\nstructure:\n${skeleton(promptArea())}` : "";
    go(startPos);
    return {
      messages: keys.map((k, i) => ({ role: roles[i], html: found.get(k)?.html ?? "<em>[This message could not be read]</em>" })),
      empty: found.size === 0,
      missing,
      unanswered,
      gaps,
      failedImages,
      report,
    };
  }

  // ---------- Button ----------
  const host = document.createElement("div");
  host.id = "make-notes-host";
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `<style>
    .main{position:fixed;right:18px;bottom:90px;z-index:2147483647}
    .report{position:fixed;right:18px;bottom:140px;z-index:2147483647;width:min(420px,90vw);box-sizing:border-box;padding:14px;
      background:#fff;color:#20262b;border:1px solid #ccd3d6;border-radius:10px;font:14px/1.5 system-ui,sans-serif;box-shadow:0 6px 24px #0004}
    .report p{margin:0 0 8px}
    .report textarea{width:100%;box-sizing:border-box;margin-bottom:8px;font:12px Consolas,monospace;color:#20262b;background:#f6f8f9}
    button{border:0;border-radius:999px;
      padding:10px 16px;background:#1f5f4a;color:#fff;font:600 13px system-ui,sans-serif;cursor:pointer;
      box-shadow:0 3px 12px #0004}
    button:hover{background:#17493a} button:disabled{opacity:.8;cursor:progress}
    button:focus-visible{outline:3px solid #8fd3ba}
  </style><button type="button" class="main">Make Notes</button>`;
  const btn = shadow.querySelector("button");

  // Page structure only (tag, class and attribute names): never chat text, titles or ids.
  function pageReport() {
    const root = document.querySelector("main") || document.body;
    const tally = (list) => {
      const m = {};
      for (const x of list) m[x] = (m[x] || 0) + 1;
      return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `${k} x${v}`).join(", ");
    };
    const els = [...root.querySelectorAll("*")];
    const attrs = els.flatMap((e) => [...e.attributes].map((a) => a.name).filter((n) => n.startsWith("data-")));
    const ids = els.map((e) => e.dataset?.testid).filter(Boolean).map((x) => x.replace(/[0-9a-f]{8,}[0-9a-f-]*|\d+/gi, "N"));
    let deep = root;
    for (;;) {
      const kids = [...deep.children].filter((c) => !c.matches("script,style"));
      const best = kids.sort((a, b) => b.textContent.length - a.textContent.length)[0];
      if (!best || !best.textContent.trim()) break;
      deep = best;
    }
    const chain = [];
    for (let e = deep; e && e !== document.body && chain.length < 25; e = e.parentElement) {
      const d = [...e.attributes].map((a) => a.name).filter((n) => n.startsWith("data-"));
      chain.push(`${e.localName} .${(e.getAttribute("class") || "").slice(0, 90)} [${d}]`);
    }
    const path = location.pathname.split("/").map((p) => (p.length > 12 ? "ID" : p)).join("/");
    return [
      `Make Notes ${chrome.runtime.getManifest().version}`,
      `path: ${path}`,
      `main: ${!!document.querySelector("main")}, elements: ${els.length}, text: ${root.textContent.length}, iframes: ${document.querySelectorAll("iframe").length}`,
      ...Object.entries(SEL).map(([k, v]) => `${k}: ${document.querySelectorAll(v).length}`),
      `attrs: ${tally(attrs)}`,
      `testids: ${tally(ids)}`,
      "chain:",
      ...chain,
    ].join("\n");
  }

  function showReport() {
    if (location.pathname === "/") {
      alert("No chat is open. Open a chat from the sidebar, then press Make Notes.");
      return;
    }
    shadow.querySelector(".report")?.remove();
    const box = document.createElement("div");
    box.className = "report";
    box.innerHTML = `<p>No messages were found on this page. Copy this report and open an issue on the project's GitHub page. It holds only the page structure, not your chat text.</p><textarea readonly rows="10" aria-label="Report"></textarea>
      <div><button type="button" class="copy">Copy report</button> <button type="button" class="close">Close</button></div>`;
    const ta = box.querySelector("textarea");
    ta.value = pageReport();
    box.querySelector(".copy").onclick = (e) => {
      ta.focus();
      ta.select();
      e.target.textContent = document.execCommand("copy") ? "Copied" : "Press Ctrl+C";
    };
    box.querySelector(".close").onclick = () => box.remove();
    shadow.append(box);
  }

  // The tab title can still be the previous chat's, so prefer the sidebar's name for this chat.
  function chatTitle() {
    const id = location.pathname.match(/\/c\/([^/]+)/)?.[1];
    const link = id && document.querySelector(`nav a[href*="/c/${CSS.escape(id)}"]`);
    const t = link?.textContent.trim() || document.title.replace(/^ChatGPT\s*[-|]\s*/i, "").replace(/\s*[-|]\s*ChatGPT$/i, "").trim();
    return !t || t === "ChatGPT" ? "My Notes" : t;
  }

  const loadedPath = location.pathname;
  const RESUME = "make-notes-resume";

  let busy = false;
  async function makeNotes() {
    if (busy) return;
    if (document.querySelector(SEL.streaming)) {
      alert("ChatGPT is still writing. Wait for the answer to finish, then press Make Notes.");
      return;
    }
    // Switching chats does not reload the page and can leave the old chat behind.
    // Start from a fresh page, then continue automatically.
    if (location.pathname !== loadedPath && location.pathname.includes("/c/")) {
      busy = true;
      btn.disabled = true;
      btn.textContent = "Opening chat...";
      sessionStorage.setItem(RESUME, location.pathname);
      location.reload();
      return;
    }
    busy = true;
    btn.disabled = true;
    btn.textContent = "Reading chat...";
    try {
      const data = await collect((n) => (btn.textContent = n === null ? "Keep this tab open" : `Reading... ${n} messages`));
      if (!data || data.empty) {
        showReport();
        return;
      }
      await chrome.storage.local.set({
        notes: { ...data, title: chatTitle(), savedAt: Date.now() },
      });
      await chrome.runtime.sendMessage({ type: "open-notes" });
    } catch (e) {
      console.error("[Make Notes]", e);
      alert("Could not make notes: " + e.message + "\nRefresh the page and try again.");
    } finally {
      busy = false;
      btn.disabled = false;
      btn.textContent = "Make Notes";
    }
  }
  btn.addEventListener("click", makeNotes);
  chrome.runtime.onMessage.addListener((m) => {
    if (m?.type === "make-notes") makeNotes();
  });

  const mount = () => host.isConnected || document.documentElement.append(host);
  mount();
  const resume = sessionStorage.getItem(RESUME);
  sessionStorage.removeItem(RESUME);
  if (resume === location.pathname) makeNotes();
  setInterval(mount, 2000); // ChatGPT re-renders can remove it
})();
