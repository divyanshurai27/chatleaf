chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.type === "open-notes") {
    chrome.tabs.create({ url: chrome.runtime.getURL("notes.html") });
  }
  if (msg?.type === "get-image") {
    getImage(msg.src).then(reply, () => reply(null));
    return true; // reply comes later
  }
});

async function getImage(src) {
  const r = await fetch(src, { credentials: "omit", signal: AbortSignal.timeout(10000) });
  const blob = await r.blob();
  if (!r.ok || !blob.type.startsWith("image/")) return null;
  return new Promise((res, rej) => {
    const f = new FileReader();
    f.onload = () => res(f.result);
    f.onerror = rej;
    f.readAsDataURL(blob);
  });
}

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.url?.startsWith("https://chatgpt.com/")) {
    chrome.tabs.create({ url: "https://chatgpt.com/" });
    return;
  }
  try {
    await chrome.tabs.sendMessage(tab.id, { type: "make-notes" });
  } catch {
    // Tab was already open when the extension was installed.
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
    await chrome.tabs.sendMessage(tab.id, { type: "make-notes" });
  }
});
