# Make Notes for ChatGPT

A Chrome and Edge extension that turns a whole ChatGPT chat into clean PDF notes.

- Reads the full chat, including long ones that load as you scroll
- Each prompt becomes a heading, with an index at the top
- Keeps tables, code, formulas and images
- Untick what you don't need, and edit the title and headings
- Three sizes: Normal, Compact and Extra compact, all with the same text

## Install

1. On this page press **Code**, then **Download ZIP**, and unzip it.
2. Open `chrome://extensions` (in Edge, `edge://extensions`).
3. Turn on **Developer mode**.
4. Press **Load unpacked** and choose the unzipped folder that contains `manifest.json`.

Keep the folder: the extension runs from it.

## Use

1. Open a chat on [chatgpt.com](https://chatgpt.com). If the page was already open, refresh it.
2. Press **Make Notes** at the bottom right, and keep the tab open while it scrolls.
3. In the notes tab, choose what to keep and pick a size.
4. Press **Save as PDF**, then choose **Save as PDF** as the destination.

It works on the ChatGPT website, not inside the desktop app. Your desktop chats appear on the website when you sign in with the same account.

## Privacy

- No server, account or tracking. Your chat is not uploaded anywhere by this extension.
- The most recent notes are kept in the browser's extension storage, and replaced the next time you press Make Notes.
- Images in a chat are downloaded from where they are hosted, so that they can be put in the notes.

## Limits

- Canvas documents and the contents of attached files are not included.
- ChatGPT changes its page from time to time, which can break this extension. If messages are missing, press **Copy report** and open an issue with it. The report holds the page structure, not your chat text.
- Check the PDF against the chat before you rely on it.

This is an independent project. It is not made or endorsed by OpenAI.
