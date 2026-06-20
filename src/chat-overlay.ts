import { pokerogueApi } from "#api/api";
import type { ChatMessage } from "#api/chat-api";
import { loggedInUser } from "#app/account";

const nicknameStorageKey = "tol.chat.nickname";
const pollMs = 3500;

function loadStoredNickname(): string {
  try {
    return localStorage.getItem(nicknameStorageKey) ?? "";
  } catch {
    return "";
  }
}

function storeNickname(nickname: string): void {
  try {
    localStorage.setItem(nicknameStorageKey, nickname);
  } catch {}
}

function formatMessage(message: ChatMessage): string {
  return `${message.nickname}: ${message.body}`;
}

function stopGameInput(event: Event): void {
  event.stopPropagation();
}

function runAsync(task: Promise<unknown>): void {
  task.catch(err => console.warn("Chat overlay task failed!", err));
}

export function initChatOverlay(): void {
  const root = document.createElement("section");
  root.id = "tolChat";
  root.className = "tol-chat collapsed";
  root.setAttribute("aria-label", "Chat");

  const bar = document.createElement("button");
  bar.type = "button";
  bar.className = "tol-chat-bar";
  bar.textContent = "Log in to use chat";

  const panel = document.createElement("div");
  panel.className = "tol-chat-panel";

  const header = document.createElement("div");
  header.className = "tol-chat-header";

  const title = document.createElement("span");
  title.className = "tol-chat-title";
  title.textContent = "Chat";

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "tol-chat-close";
  closeButton.textContent = "Close";

  const messagesEl = document.createElement("div");
  messagesEl.className = "tol-chat-messages";

  const form = document.createElement("form");
  form.className = "tol-chat-form";

  const nicknameInput = document.createElement("input");
  nicknameInput.className = "tol-chat-nickname";
  nicknameInput.maxLength = 16;
  nicknameInput.placeholder = "Nick";
  nicknameInput.setAttribute("autocomplete", "nickname");

  const messageInput = document.createElement("input");
  messageInput.className = "tol-chat-input";
  messageInput.maxLength = 180;
  messageInput.placeholder = "Message";
  messageInput.autocomplete = "off";

  const sendButton = document.createElement("button");
  sendButton.type = "submit";
  sendButton.className = "tol-chat-send";
  sendButton.textContent = "Send";

  header.append(title, closeButton);
  form.append(nicknameInput, messageInput, sendButton);
  panel.append(header, messagesEl, form);
  root.append(bar, panel);
  document.body.append(root);

  let lastId = 0;
  let latestMessage = "";
  const renderedIds = new Set<number>();

  function defaultNickname(): string {
    return loadStoredNickname() || loggedInUser?.chatNickname || loggedInUser?.username || "";
  }

  function setExpanded(expanded: boolean): void {
    root.classList.toggle("collapsed", !expanded);
    root.classList.toggle("expanded", expanded);
    if (expanded) {
      nicknameInput.value ||= defaultNickname();
      runAsync(pollMessages());
      setTimeout(() => messageInput.focus(), 0);
    }
  }

  function appendMessages(messages: ChatMessage[]): void {
    for (const message of messages) {
      if (renderedIds.has(message.id)) {
        continue;
      }
      renderedIds.add(message.id);
      lastId = Math.max(lastId, message.id);
      latestMessage = formatMessage(message);

      const row = document.createElement("p");
      row.className = message.mine ? "mine" : "";

      const nick = document.createElement("span");
      nick.className = "tol-chat-message-nick";
      nick.textContent = message.nickname;

      const body = document.createElement("span");
      body.className = "tol-chat-message-body";
      body.textContent = message.body;

      row.append(nick, document.createTextNode(": "), body);
      messagesEl.append(row);
    }

    while (messagesEl.childElementCount > 60) {
      messagesEl.firstElementChild?.remove();
    }

    if (latestMessage) {
      bar.textContent = latestMessage;
    }
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  async function pollMessages(): Promise<void> {
    const messages = await pokerogueApi.chat.getMessages(lastId || undefined);
    if (!messages) {
      if (!latestMessage) {
        bar.textContent = "Log in to use chat";
      }
      return;
    }
    if (messages.length === 0 && !latestMessage) {
      bar.textContent = "Chat ready";
      return;
    }
    appendMessages(messages);
  }

  async function loadProfile(): Promise<void> {
    const storedNickname = loadStoredNickname();
    if (storedNickname) {
      nicknameInput.value = storedNickname;
      return;
    }
    const nickname = await pokerogueApi.chat.getProfile();
    if (nickname) {
      nicknameInput.value = nickname;
      storeNickname(nickname);
    }
  }

  bar.addEventListener("click", () => setExpanded(true));
  closeButton.addEventListener("click", () => setExpanded(false));
  root.addEventListener("pointerdown", stopGameInput);
  root.addEventListener("pointerup", stopGameInput);
  root.addEventListener("click", stopGameInput);
  root.addEventListener("keydown", stopGameInput);

  form.addEventListener("submit", event => {
    event.preventDefault();
    const body = messageInput.value.trim();
    const nickname = (nicknameInput.value.trim() || defaultNickname()).slice(0, 16);
    if (!body || !nickname) {
      return;
    }

    sendButton.disabled = true;
    runAsync(
      pokerogueApi.chat.postMessage(body, nickname).then(message => {
        sendButton.disabled = false;
        if (!message) {
          return;
        }
        nicknameInput.value = message.nickname;
        storeNickname(message.nickname);
        messageInput.value = "";
        appendMessages([message]);
      }),
    );
  });

  runAsync(loadProfile());
  runAsync(pollMessages());
  window.setInterval(() => runAsync(pollMessages()), pollMs);
}
