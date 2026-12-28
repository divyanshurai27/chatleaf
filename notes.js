const $ = (id) => document.getElementById(id);

function parse(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const f = document.createDocumentFragment();
  f.append(...doc.body.childNodes);
  return f;
}

function heading(text) {
  const line = text.split("\n").find((l) => l.trim())?.trim() || "Image";
  if (line.length <= 90) return line;
  return line.slice(0, 90).replace(/\s+\S*$/, "") + "…";
}

// One section per prompt, holding the answer(s) that follow it.
function group(messages) {
  const out = [];
  for (const m of messages) {
    if (m.role === "user" || !out.length) out.push({ prompt: null, answers: [] });
    const s = out[out.length - 1];
    if (m.role === "user") s.prompt = m.html;
    else s.answers.push(m.html);
  }
  return out;
}

function refresh() {
  const list = $("index").querySelector("ol");
  list.replaceChildren();
  let n = 0;
  const all = document.querySelectorAll("section");
  for (const s of all) {
    const on = s.querySelector(".pick").checked;
    s.classList.toggle("off", !on);
    s.classList.toggle("first", on && n === 0);
    s.querySelector(".num").textContent = on ? `${++n}.` : "";
    if (!on) continue;
    const a = document.createElement("a");
    a.href = "#" + s.id;
    a.textContent = s.querySelector(".text").textContent;
    const li = document.createElement("li");
    li.append(a);
    list.append(li);
  }
  $("count").textContent = `${n} of ${all.length} selected`;
  $("save").disabled = n === 0;
  $("index").hidden = !$("showIndex").checked || n < 2;
  document.body.classList.toggle("no-prompts", !$("showPrompts").checked);
  document.title = $("title").textContent.trim() || "Notes";
}

function render(notes) {
  $("title").textContent = notes.title;
  $("date").textContent = new Date(notes.savedAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

  const groups = group(notes.messages);
  const promptText = (g) => (g.prompt ? parse(g.prompt).textContent.trim().toLowerCase() : "");
  const times = {};
  for (const g of groups) times[promptText(g)] = (times[promptText(g)] || 0) + 1;

  groups.forEach((g, i) => {
    const s = document.createElement("section");
    s.id = "s" + (i + 1);
    const prompt = document.createElement("div");
    prompt.className = "prompt";
    if (g.prompt) prompt.append(parse(g.prompt));
    const full = prompt.textContent.trim();
    let short = g.prompt ? heading(full) : "Introduction";
    // The same prompt many times ("next chapter") makes a useless index: use the answer's own heading.
    if (times[promptText(g)] > 1) {
      const h = g.answers.map((a) => parse(a).querySelector("h1,h2,h3")?.textContent.trim()).find(Boolean);
      if (h) short = heading(h);
    }

    const h = document.createElement("h2");
    const pick = Object.assign(document.createElement("input"), { type: "checkbox", className: "pick", checked: true });
    pick.setAttribute("aria-label", "Include: " + short);
    const num = Object.assign(document.createElement("span"), { className: "num" });
    const text = Object.assign(document.createElement("span"), { className: "text", textContent: short });
    text.contentEditable = "plaintext-only";
    text.spellcheck = false;
    h.append(pick, num, text);
    s.append(h);
    // The heading already says it when the prompt is one short line.
    if (g.prompt && (full !== short || prompt.querySelector("img"))) s.append(prompt);
    for (const html of g.answers) {
      const a = document.createElement("div");
      a.className = "answer";
      a.append(parse(html));
      markOptions(a);
      s.append(a);
    }
    if (!g.answers.length) {
      const a = document.createElement("div");
      a.className = "answer";
      a.innerHTML = "<em>[No answer found for this prompt]</em>";
      s.append(a);
    }
    $("sections").append(s);
  });

  for (const img of document.querySelectorAll('section img[src^="http"]')) {
    const lost = () => {
      const e = document.createElement("em");
      e.textContent = `[Image could not be saved${img.alt ? ": " + img.alt : ""}]`;
      img.replaceWith(e);
    };
    if (img.complete && !img.naturalWidth) lost();
    else img.addEventListener("error", lost);
  }

  const warn = [];
  if (notes.missing) warn.push(`${notes.missing} message(s) could not be read. Refresh the chat and try again, or check them by hand.`);
  if (notes.unanswered) warn.push(`${notes.unanswered} prompt(s) have no answer in these notes. Refresh the chat and try again. If it keeps happening, press Copy report and open an issue on GitHub.`);
  if (notes.gaps) warn.push("Some messages may have been skipped. Make the notes again and keep the ChatGPT tab open.");
  if (notes.failedImages) warn.push(`${notes.failedImages} image(s) could not be saved.`);
  $("warn").textContent = warn.join(" ");
  if (notes.report) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = "Copy report";
    b.onclick = async () => {
      await navigator.clipboard.writeText(notes.report);
      b.textContent = "Copied";
    };
    $("warn").append(" ", b);
  }
  $("warn").hidden = !warn.length;
  refresh();
}

// Page margins cannot be set from a class, so they get their own small stylesheet.
const MARGINS = { normal: "17mm 16mm 18mm", compact: "11mm 12mm 14mm", mini: "9mm 10mm 13mm" };
function setSize(size) {
  if (!Object.hasOwn(MARGINS, size)) size = "compact";
  $("size").value = size;
  document.body.dataset.size = size;
  $("page").textContent = `@page { margin: ${MARGINS[size]} }`;
}

// Short choices listed one per line (quiz options) can share a line in Extra compact.
function markOptions(root) {
  for (const box of root.querySelectorAll("div")) {
    const kids = [...box.children];
    const loose = [...box.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.data.trim());
    if (loose || kids.length < 3 || kids.length > 6) continue;
    const short = (k) => k.localName === "div" && k.textContent.trim() && k.textContent.trim().length <= 60 && !k.querySelector("p,ul,ol,table,pre,img,h1,h2,h3,h4,h5,h6,math,br");
    if (kids.every(short)) box.classList.add("options");
  }
}

$("size").onchange = () => {
  setSize($("size").value);
  chrome.storage.local.set({ size: $("size").value });
};
document.addEventListener("input", refresh);
$("support").onclick = () => $("supportBox").showModal();
$("supportClose").onclick = () => $("supportBox").close();
$("supportCopy").onclick = async () => {
  await navigator.clipboard.writeText("flashever80@okaxis");
  $("supportCopy").textContent = "Copied";
};
const setAll = (v) => {
  document.querySelectorAll(".pick").forEach((p) => (p.checked = v));
  refresh();
};
$("all").onclick = () => setAll(true);
$("none").onclick = () => setAll(false);
$("save").onclick = async () => {
  const waiting = [...document.images].filter((i) => !i.complete);
  const loaded = Promise.all(waiting.map((i) => new Promise((r) => (i.onload = i.onerror = r))));
  await Promise.race([loaded, new Promise((r) => setTimeout(r, 8000))]);
  window.print();
};

chrome.storage.local.get(["notes", "size"]).then(({ notes, size }) => {
  setSize(size);
  if (notes) render(notes);
  else {
    $("warn").textContent = "No notes yet. Open a chat on chatgpt.com and press Make Notes.";
    $("warn").hidden = false;
  }
});
