<p align="center">
  <img src="docs/banner.png" alt="ChatLeaf: turn a whole chat into clean PDF notes" width="100%">
</p>

<p align="center">
  <img src="https://img.shields.io/github/manifest-json/v/divyanshurai27/chatleaf?color=1f5f4a&label=version" alt="Version">
  <img src="https://img.shields.io/badge/Chrome%20%26%20Edge-131%2B-1f5f4a" alt="Chrome and Edge 131 or later">
  <img src="https://img.shields.io/badge/Manifest-V3-1f5f4a" alt="Manifest V3">
  <img src="https://img.shields.io/badge/tracking-none-1f5f4a" alt="No tracking">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-1f5f4a" alt="MIT License"></a>
</p>

<p align="center">
  <b><a href="https://github.com/divyanshurai27/chatleaf/archive/refs/heads/main.zip">⬇ Download</a></b> ·
  <a href="#install">Install</a> ·
  <a href="#use">Use</a> ·
  <a href="#privacy">Privacy</a> ·
  <a href="#support-chatleaf">Support</a> ·
  <a href="https://github.com/divyanshurai27/chatleaf/issues">Report a problem</a>
</p>

You asked ChatGPT to teach you a topic, and now the best explanation is buried in a chat you have to scroll through. **ChatLeaf** is a browser extension that turns that chat into notes you can revise from, print and keep.

![Notes made from a chat, with an index, code, a formula and a table](docs/notes.png)

## What you get

| | |
|---|---|
| 📖 **The whole chat** | Long chats too. It scrolls through the page and collects every message. |
| 🗂️ **An index** | Each prompt becomes a heading. Asked "next chapter" ten times? The headings come from the answers instead. |
| 🧮 **Formatting kept** | Tables, code with colours, formulas, lists and images. |
| ✂️ **Only what matters** | Untick the "thanks!" messages. Click the title or a heading to rename it. |
| 📄 **Fewer pages** | Three sizes, with the same text in each. |
| 🔒 **No server** | The notes are made in your browser. |

### Same text, half the pages

<img src="docs/sizes.png" alt="Pages for one long chat: Normal 160, Compact 99, Extra compact 78" width="640">

Measured on one long study chat with 36 images. Your numbers will vary.

## Install

It is not on the Chrome Web Store yet, so you add it by hand. It takes about a minute.

1. **[Download the ZIP](https://github.com/divyanshurai27/chatleaf/archive/refs/heads/main.zip)** and unzip it.
2. Open `chrome://extensions`. In Edge, open `edge://extensions`.
3. Turn on **Developer mode**.
4. Press **Load unpacked** and choose the folder that contains `manifest.json`.

> [!IMPORTANT]
> Keep that folder where it is. The extension runs from it.

**To update:** download the ZIP again, replace the files in the folder, and press the reload icon on the extension's card.

## Use

1. Open a chat on [chatgpt.com](https://chatgpt.com). If the page was already open, refresh it once.
2. Press **Make Notes** at the bottom right. Keep the tab open while it scrolls.
3. In the notes tab, untick what you don't need and pick a size.
4. Press **Save as PDF**, then choose **Save as PDF** as the destination.

> [!TIP]
> Using the ChatGPT desktop app? Sign in to chatgpt.com with the same account and your chats will be there.

## Privacy

- There is no server, account or tracking, and the extension does not upload your chat.
- Your latest notes stay in the browser's extension storage until you make new ones.
- Images in a chat are downloaded from the sites that host them, so they can go in the notes.

## Good to know

- Canvas documents and the contents of attached files are not included.
- Check the PDF against the chat before you rely on it.
- ChatGPT changes its page from time to time, and that can break this extension. If messages are missing, press **Copy report** in the yellow bar and paste it into a [new issue](https://github.com/divyanshurai27/chatleaf/issues/new). The report describes the page structure and leaves out your chat text.

## Help out

Found a bug or have an idea? [Open an issue](https://github.com/divyanshurai27/chatleaf/issues). If the notes helped you study, a ⭐ helps other students find this.

## Support ChatLeaf

ChatLeaf is free. If it saved you time before an exam or an interview, you can send any amount by UPI. ☕

<img src="docs/support-qr.png" alt="UPI QR code for flashever80@okaxis" width="220">

Scan with any UPI app, or pay to `flashever80@okaxis`.

## License

The code is under the [MIT License](LICENSE). The ChatLeaf name, logo and UPI details are not part of that license: if you publish your own version, please use your own.

<sub>An independent project, not made or endorsed by OpenAI.</sub>
