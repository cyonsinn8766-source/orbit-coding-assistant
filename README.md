# Orbit — personal coding assistant

Orbit is a small installable web app for Android and desktop. It uses Google's Gemini Developer API and defaults to `gemini-helium`, which Google currently lists with free-tier input and output pricing. Free model availability and quotas can change, and Google may use free-tier prompts and responses to improve its products; read Google's [pricing](https://ai.google.dev/gemini-api/docs/pricing) and [terms](https://ai.google.dev/gemini-api/docs/terms).

## Get started

1. Open [Google AI Studio's API key page](https://aistudio.google.com/app/apikey), sign in, and create an API key for the Gemini Developer API. Google may require account, location, or project verification.
2. In this repository's [Pages settings](https://github.com/cyonsinn8766-source/orbit-coding-assistant/settings/pages), choose **GitHub Actions** under **Build and deployment** and save. GitHub requires this one-time owner action; the workflow token cannot enable Pages itself.
3. After the workflow succeeds, open `https://cyonsinn8766-source.github.io/orbit-coding-assistant/`. The source files are public, but they do not contain your API key. Do not commit your key or add it to these files.
4. Open the same HTTPS URL on your Android phone and computer. Add it to the Android home screen from Chrome's menu; on desktop, use the browser's install-app control if available. Enter the key separately on each device.

The page shell can open offline after its first visit, but AI responses need an internet connection. Chats stay in memory and are not synchronized between devices. Use **Export** to save a Markdown transcript.

## Local preview

With Python installed, run `python -m http.server 8080` in this folder and open `http://localhost:8080` on the computer. For installation on both devices, publish over HTTPS; local HTTP on a phone usually does not meet PWA installation requirements.

## What it can do

- Generate and explain code, help debug, write drafts, brainstorm, and answer questions.
- Attach text/code files as prompt context (up to 200 KB per file and 500 KB total).
- Copy generated code or responses, and export the conversation.

It does not execute generated code, access a project directory, or apply edits to files. Review generated code before using it.

## API key safety

This is a static app that sends requests directly from each browser to Google. A saved key is kept in that browser's local storage; it is not included in the public source, but local storage is not a secure vault. Only enter a key on a host you trust, and never use a shared device. For stronger protection or a multi-user service, put the API key behind a server-side proxy with authentication and rate limits.
