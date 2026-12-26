const MODEL = "gemini-helium";
const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models/";
const KEY_STORAGE = "orbit.geminiApiKey";
const MAX_FILE_SIZE = 200_000;
const MAX_TOTAL_FILE_SIZE = 500_000;
const MODE_INSTRUCTIONS = {
  code: "You are Orbit, a thoughtful senior software engineer. Help with programming, debugging, architecture, and code review. Give working, clearly explained code in fenced code blocks. Ask a focused question only when essential. Never claim you ran code or changed files.",
  write: "You are Orbit, a skilled writing partner. Help draft, edit, brainstorm, and improve writing. Match the requested audience, format, and tone. Be clear and useful.",
  ask: "You are Orbit, a knowledgeable and approachable assistant. Answer questions clearly and accurately. Explain assumptions and uncertainty rather than inventing facts."
};
const MODE_HINTS = {
  code: "Build, debug, or understand code",
  write: "Draft, edit, or brainstorm",
  ask: "Ask anything or learn something"
};

const form = document.querySelector("#chat-form");
const input = document.querySelector("#message-input");
const messagesElement = document.querySelector("#messages");
const welcome = document.querySelector("#welcome");
const sendButton = document.querySelector("#send-button");
const clearButton = document.querySelector("#clear-button");
const downloadButton = document.querySelector("#download-button");
const fileInput = document.querySelector("#file-input");
const attachmentList = document.querySelector("#attachment-list");
const settingsDialog = document.querySelector("#settings-dialog");
const apiKeyInput = document.querySelector("#api-key");
const rememberKey = document.querySelector("#remember-key");
const settingsFeedback = document.querySelector("#settings-feedback");
const toast = document.querySelector("#toast");

let conversation = [];
let attachments = [];
let mode = "code";
let deferredInstallPrompt;
let toastTimeout;

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove("visible"), 3200);
}

function currentKey() {
  return apiKeyInput.value.trim();
}

function syncKeyStorage() {
  if (rememberKey.checked && currentKey()) {
    localStorage.setItem(KEY_STORAGE, currentKey());
  } else {
    localStorage.removeItem(KEY_STORAGE);
  }
}

function updateKeyStatus() {
  const connected = Boolean(currentKey());
  const status = document.querySelector("#connection-status");
  status.lastChild.textContent = connected ? " Key ready" : " Free model";
  status.classList.toggle("connected", connected);
}

function openSettings() {
  settingsFeedback.textContent = "";
  settingsDialog.showModal();
}

function makeAssistantSystemInstruction() {
  return `${MODE_INSTRUCTIONS[mode]}\n\nIf the user provided file attachments, use them as context but do not assume you can modify or execute those files.`;
}

function appendMessage(role, text, isTyping = false) {
  const row = document.createElement("article");
  row.className = `message ${role}`;
  row.setAttribute("aria-label", role === "user" ? "Your message" : "Assistant response");

  if (role === "assistant") {
    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = "✳";
    row.append(avatar);
  }

  const body = document.createElement("div");
  body.className = "message-body";
  if (isTyping) {
    const indicator = document.createElement("span");
    indicator.className = "typing-indicator";
    indicator.setAttribute("aria-label", "Thinking");
    for (let index = 0; index < 3; index += 1) indicator.append(document.createElement("span"));
    body.append(indicator);
  } else {
    renderMessageText(body, text, role);
  }
  row.append(body);
  messagesElement.append(row);
  messagesElement.scrollTop = messagesElement.scrollHeight;
  return row;
}

function renderMessageText(container, text, role) {
  const segments = text.split(/```([^\n`]*)\n?([\s\S]*?)```/g);
  for (let index = 0; index < segments.length; index += 1) {
    if (index % 3 === 0) {
      const plain = segments[index].trim();
      if (plain) {
        const paragraph = document.createElement("p");
        paragraph.textContent = plain;
        container.append(paragraph);
      }
    } else if (index % 3 === 1) {
      const language = segments[index].trim() || "code";
      const code = segments[index + 1].replace(/\n$/, "");
      const header = document.createElement("div");
      header.className = "code-header";
      const languageLabel = document.createElement("span");
      languageLabel.textContent = language;
      const copyButton = document.createElement("button");
      copyButton.className = "copy-code";
      copyButton.type = "button";
      copyButton.textContent = "Copy code";
      copyButton.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(code);
          showToast("Code copied");
        } catch (error) {
          showToast("Clipboard access is unavailable in this browser.");
        }
      });
      header.append(languageLabel, copyButton);
      const pre = document.createElement("pre");
      const codeElement = document.createElement("code");
      codeElement.textContent = code;
      pre.append(codeElement);
      container.append(header, pre);
    }
  }
  if (!container.childNodes.length) {
    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    container.append(paragraph);
  }
  if (role === "assistant") {
    const copyButton = document.createElement("button");
    copyButton.className = "copy-code";
    copyButton.type = "button";
    copyButton.textContent = "Copy response";
    copyButton.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(text);
        showToast("Response copied");
      } catch (error) {
        showToast("Clipboard access is unavailable in this browser.");
      }
    });
    container.append(copyButton);
  }
}

function updateChatActions() {
  const hasConversation = conversation.length > 0;
  clearButton.disabled = !hasConversation;
  downloadButton.disabled = !hasConversation;
}

function displayError(message) {
  appendMessage("assistant", `I couldn't complete that request. ${message}`);
}

async function requestModelResponse() {
  const key = currentKey();
  const response = await fetch(`${API_BASE}${MODEL}:generateContent?key=${encodeURIComponent(key)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: makeAssistantSystemInstruction() }] },
      contents: conversation.map(({ role, text }) => ({
        role: role === "assistant" ? "model" : "user",
        parts: [{ text }]
      })),
      generationConfig: { temperature: 0.7, maxOutputTokens: 8192 }
    }),
    signal: AbortSignal.timeout(90_000)
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = result?.error?.message || `The API returned HTTP ${response.status}.`;
    if (response.status === 400 || response.status === 403) {
      throw new Error(`${detail} Check that your key is valid and the Gemini API is enabled for its project.`);
    }
    if (response.status === 429) {
      throw new Error(`${detail} The free-tier quota may be reached; wait and try again later.`);
    }
    throw new Error(detail);
  }

  const answer = result?.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || "")
    .join("")
    .trim();
  if (!answer) {
    const blockReason = result?.promptFeedback?.blockReason;
    throw new Error(blockReason
      ? `Google could not answer this prompt (${blockReason}). Try rephrasing it.`
      : "The model returned an empty response. Please try again.");
  }
  return answer;
}

function composeUserText(message) {
  if (!attachments.length) return message;
  const files = attachments.map(({ name, content }) =>
    `--- File: ${name} ---\n${content}\n--- End file ---`
  ).join("\n\n");
  return `${message}\n\nUse these attached text files as context:\n\n${files}`;
}

async function sendMessage(message) {
  if (!currentKey()) {
    openSettings();
    showToast("Add your Gemini API key to start chatting.");
    return;
  }

  const text = composeUserText(message);
  conversation.push({ role: "user", text });
  welcome.hidden = true;
  appendMessage("user", message);
  attachments.forEach(({ name }) => {
    const note = document.createElement("p");
    note.className = "attachment-note";
    note.textContent = `Attached: ${name}`;
    messagesElement.lastElementChild.querySelector(".message-body").append(note);
  });
  attachments = [];
  renderAttachments();
  updateChatActions();
  const thinkingRow = appendMessage("assistant", "", true);
  sendButton.disabled = true;
  input.disabled = true;

  try {
    const answer = await requestModelResponse();
    conversation.push({ role: "assistant", text: answer });
    thinkingRow.remove();
    appendMessage("assistant", answer);
  } catch (error) {
    thinkingRow.remove();
    const messageText = error.name === "TimeoutError"
      ? "The request took too long. Check your connection and try again."
      : error.name === "TypeError"
        ? "Could not connect to Google. Check your internet connection and try again."
        : error.message;
    displayError(messageText);
    conversation.pop();
  } finally {
    sendButton.disabled = false;
    input.disabled = false;
    input.focus();
    updateChatActions();
  }
}

function renderAttachments() {
  attachmentList.replaceChildren();
  attachmentList.hidden = attachments.length === 0;
  attachments.forEach((file, index) => {
    const chip = document.createElement("div");
    chip.className = "attachment-chip";
    const label = document.createElement("span");
    label.textContent = file.name;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.setAttribute("aria-label", `Remove ${file.name}`);
    remove.textContent = "×";
    remove.addEventListener("click", () => {
      attachments.splice(index, 1);
      renderAttachments();
    });
    chip.append(label, remove);
    attachmentList.append(chip);
  });
}

async function addFiles(fileList) {
  let totalSize = attachments.reduce((sum, file) => sum + file.size, 0);
  for (const file of fileList) {
    if (file.size > MAX_FILE_SIZE) {
      showToast(`${file.name} is too large. Each file must be under 200 KB.`);
      continue;
    }
    if (totalSize + file.size > MAX_TOTAL_FILE_SIZE) {
      showToast("Attachments must total less than 500 KB.");
      break;
    }
    try {
      const content = await file.text();
      if (content.includes("\u0000")) {
        showToast(`${file.name} looks like a binary file; only text files can be attached.`);
        continue;
      }
      attachments.push({ name: file.name, content, size: file.size });
      totalSize += file.size;
    } catch (error) {
      showToast(`Could not read ${file.name}.`);
    }
  }
  renderAttachments();
  fileInput.value = "";
}

function clearConversation() {
  conversation = [];
  attachments = [];
  messagesElement.replaceChildren();
  messagesElement.append(welcome);
  welcome.hidden = false;
  renderAttachments();
  updateChatActions();
}

function exportConversation() {
  if (!conversation.length) return;
  const markdown = conversation.map(({ role, text }) =>
    `## ${role === "user" ? "You" : "Orbit"}\n\n${text}`
  ).join("\n\n---\n\n");
  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `orbit-chat-${new Date().toISOString().slice(0, 10)}.md`;
  link.click();
  URL.revokeObjectURL(url);
}

document.querySelectorAll(".mode-button").forEach((button) => {
  button.addEventListener("click", () => {
    mode = button.dataset.mode;
    document.querySelectorAll(".mode-button").forEach((item) =>
      item.classList.toggle("active", item === button)
    );
    document.querySelector("#mode-hint").textContent = MODE_HINTS[mode];
  });
});

document.querySelectorAll(".suggestion").forEach((button) => {
  button.addEventListener("click", () => {
    input.value = button.dataset.prompt;
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  });
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const message = input.value.trim();
  if (!message || sendButton.disabled) return;
  if (!currentKey()) {
    openSettings();
    showToast("Add your Gemini API key to start chatting.");
    return;
  }
  input.value = "";
  sendMessage(message);
});

input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    form.requestSubmit();
  }
});

fileInput.addEventListener("change", () => addFiles(fileInput.files));
clearButton.addEventListener("click", clearConversation);
downloadButton.addEventListener("click", exportConversation);
document.querySelector("#settings-button").addEventListener("click", openSettings);
document.querySelector("#save-settings").addEventListener("click", () => {
  if (!currentKey()) {
    settingsFeedback.textContent = "Paste a Gemini API key first.";
    return;
  }
  syncKeyStorage();
  updateKeyStatus();
  settingsFeedback.textContent = rememberKey.checked
    ? "Key saved in this browser."
    : "Key ready for this session; it won't be saved after you close this page.";
});
document.querySelector("#forget-key").addEventListener("click", () => {
  localStorage.removeItem(KEY_STORAGE);
  apiKeyInput.value = "";
  rememberKey.checked = false;
  settingsFeedback.textContent = "Saved key removed from this browser.";
  updateKeyStatus();
});
apiKeyInput.addEventListener("input", () => {
  if (rememberKey.checked) syncKeyStorage();
  updateKeyStatus();
});
rememberKey.addEventListener("change", syncKeyStorage);
document.querySelector("#toggle-key").addEventListener("click", (event) => {
  const visible = apiKeyInput.type === "text";
  apiKeyInput.type = visible ? "password" : "text";
  event.currentTarget.textContent = visible ? "Show" : "Hide";
});
document.querySelector("#install-button").addEventListener("click", async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  document.querySelector("#install-button").hidden = true;
});

const savedKey = localStorage.getItem(KEY_STORAGE);
if (savedKey) {
  apiKeyInput.value = savedKey;
  rememberKey.checked = true;
}
updateKeyStatus();

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  document.querySelector("#install-button").hidden = false;
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      console.error("Orbit offline shell could not be installed.", error);
    });
  });
}
