"use client";

import {
  useEffect,
  useRef,
  useState,
  type UIEvent,
} from "react";
import { MAX_MESSAGE_LENGTH, trimHistory } from "@/lib/chat-validation";
import { readChatStream } from "@/lib/stream-client";
import type { ChatMessage as ApiChatMessage, ChatTurnInput } from "@/lib/types";
import ChatMessage, { type UiMessage } from "./ChatMessage";
import Composer from "./Composer";
import EmptyState from "./EmptyState";
import { BookIcon, MenuIcon } from "./Icons";
import Sidebar from "./Sidebar";
import styles from "./ChatShell.module.css";

interface ChatShellProps {
  topics: string[];
}

let messageCounter = 0;

function createMessageId(): string {
  messageCounter += 1;
  return `message-${Date.now()}-${messageCounter}`;
}

function toApiHistory(messages: UiMessage[]): ApiChatMessage[] {
  const history: ApiChatMessage[] = [];

  for (const message of messages) {
    if (!message.content.trim()) continue;

    if (message.role === "user") {
      history.push({ role: "user", content: message.content });
      continue;
    }

    if (message.status === "done" || message.status === "stopped") {
      history.push({ role: "assistant", content: message.content });
    }
  }

  return trimHistory(history);
}

function extractErrorMessage(value: unknown): string | null {
  if (typeof value !== "object" || value === null || !("error" in value)) {
    return null;
  }

  const message = (value as { error?: unknown }).error;
  return typeof message === "string" && message.trim() ? message : null;
}

export default function ChatShell({ topics }: ChatShellProps) {
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  const abortRef = useRef<AbortController | null>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const shouldAutoScrollRef = useRef(true);
  const lastAutoScrollTopRef = useRef(0);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!sidebarOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSidebarOpen(false);
        window.requestAnimationFrame(() => menuButtonRef.current?.focus());
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [sidebarOpen]);

  useEffect(() => {
    const container = transcriptRef.current;
    if (!container) return;

    if (messages.length === 0) {
      container.scrollTop = 0;
      lastAutoScrollTopRef.current = 0;
      shouldAutoScrollRef.current = true;
      return;
    }

    if (!shouldAutoScrollRef.current) return;

    container.scrollTop = container.scrollHeight;
    lastAutoScrollTopRef.current = container.scrollTop;
  }, [messages]);

  function patchMessage(id: string, patch: Partial<UiMessage>) {
    setMessages((current) =>
      current.map((message) =>
        message.id === id ? { ...message, ...patch } : message,
      ),
    );
  }

  async function runAssistant(turn: ChatTurnInput, assistantId: string) {
    const controller = new AbortController();
    abortRef.current = controller;
    setIsStreaming(true);
    setAnnouncement("The assistant is preparing an answer.");

    let receivedDone = false;
    let receivedError = false;

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(turn),
        signal: controller.signal,
      });

      if (!response.ok) {
        const fallback =
          "The assistant could not answer right now. Please try again.";
        let errorMessage = fallback;

        try {
          const data: unknown = await response.json();
          errorMessage = extractErrorMessage(data) ?? fallback;
        } catch {
          errorMessage = fallback;
        }

        receivedError = true;
        patchMessage(assistantId, { status: "error", error: errorMessage });
        setAnnouncement(errorMessage);
        return;
      }

      if (!response.body) {
        throw new Error("Streaming is unavailable in this browser.");
      }

      await readChatStream(response.body, (event) => {
        switch (event.type) {
          case "references":
            patchMessage(assistantId, { references: event.references });
            break;
          case "delta":
            setMessages((current) =>
              current.map((message) =>
                message.id === assistantId
                  ? { ...message, content: message.content + event.text }
                  : message,
              ),
            );
            break;
          case "done":
            receivedDone = true;
            patchMessage(assistantId, { status: "done" });
            setAnnouncement("The assistant finished answering.");
            break;
          case "error":
            receivedError = true;
            patchMessage(assistantId, {
              status: "error",
              error: event.message,
            });
            setAnnouncement(event.message);
            break;
        }
      });

      if (!receivedDone && !receivedError) {
        const message =
          "The response ended before it was complete. Please try again.";
        patchMessage(assistantId, { status: "error", error: message });
        setAnnouncement(message);
      }
    } catch {
      if (controller.signal.aborted) {
        if (
          abortRef.current === controller &&
          !receivedDone &&
          !receivedError
        ) {
          patchMessage(assistantId, { status: "stopped" });
          setAnnouncement("Response stopped.");
        }
        return;
      }

      if (receivedDone || receivedError) return;

      const message =
        "We couldn't reach the assistant. Check your connection and try again.";
      patchMessage(assistantId, { status: "error", error: message });
      setAnnouncement(message);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setIsStreaming(false);
      }
    }
  }

  function focusComposer() {
    window.requestAnimationFrame(() => composerRef.current?.focus());
  }

  function sendMessage(rawText: string) {
    const message = rawText.trim();
    if (!message || isStreaming || abortRef.current) return;

    const assistantId = createMessageId();
    const userMessage: UiMessage = {
      id: createMessageId(),
      role: "user",
      content: message,
    };
    const assistantMessage: UiMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      status: "streaming",
    };
    const history = toApiHistory(messages);

    shouldAutoScrollRef.current = true;
    setMessages((current) => [...current, userMessage, assistantMessage]);
    setInput("");
    focusComposer();

    void runAssistant({ message, history }, assistantId);
  }

  function retryAssistant(assistantId: string) {
    if (abortRef.current) return;

    const failedIndex = messages.findIndex(
      (message) => message.id === assistantId,
    );
    if (failedIndex <= 0) return;

    let userIndex = failedIndex - 1;
    while (userIndex >= 0 && messages[userIndex].role !== "user") {
      userIndex -= 1;
    }
    if (userIndex < 0) return;

    const userMessage = messages[userIndex];
    const history = toApiHistory(messages.slice(0, userIndex));
    const newAssistantId = createMessageId();

    shouldAutoScrollRef.current = true;
    setMessages((current) =>
      current.map((message) =>
        message.id === assistantId
          ? {
              id: newAssistantId,
              role: "assistant",
              content: "",
              status: "streaming",
            }
          : message,
      ),
    );
    focusComposer();

    void runAssistant(
      { message: userMessage.content, history },
      newAssistantId,
    );
  }

  function stopStreaming() {
    abortRef.current?.abort();
    focusComposer();
  }

  function handleNewChat() {
    abortRef.current?.abort();
    abortRef.current = null;
    setMessages([]);
    setIsStreaming(false);
    setInput("");
    setSidebarOpen(false);
    setAnnouncement("Started a new study session.");
    focusComposer();
  }

  function handlePrompt(prompt: string) {
    setSidebarOpen(false);

    if (isStreaming || abortRef.current) {
      setInput(prompt);
      focusComposer();
      return;
    }

    sendMessage(prompt);
  }

  function closeSidebar() {
    setSidebarOpen(false);
    window.requestAnimationFrame(() => menuButtonRef.current?.focus());
  }

  function handleTranscriptScroll(event: UIEvent<HTMLDivElement>) {
    const container = event.currentTarget;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;

    if (shouldAutoScrollRef.current) {
      if (
        container.scrollTop < lastAutoScrollTopRef.current - 8 &&
        distanceFromBottom > 96
      ) {
        shouldAutoScrollRef.current = false;
      }
      return;
    }

    if (distanceFromBottom < 96) {
      shouldAutoScrollRef.current = true;
    }
  }

  return (
    <div className={styles.shell}>
      <Sidebar
        open={sidebarOpen}
        topics={topics}
        isBusy={isStreaming}
        onClose={closeSidebar}
        onNewChat={handleNewChat}
        onPrompt={handlePrompt}
      />

      {sidebarOpen ? (
        <button
          type="button"
          className={styles.overlay}
          tabIndex={-1}
          aria-label="Close study tools"
          onClick={closeSidebar}
        />
      ) : null}

      <main className={styles.main}>
        <header className={styles.topbar}>
          <button
            ref={menuButtonRef}
            type="button"
            className={styles.menuButton}
            onClick={() => setSidebarOpen(true)}
            aria-label="Open study tools"
            aria-controls="study-sidebar"
            aria-expanded={sidebarOpen}
          >
            <MenuIcon size={20} />
          </button>

          <div className={styles.topbarTitle}>
            <span className={styles.topbarHeading}>Study session</span>
            <span className={styles.topbarSubtitle}>
              Notes-aware answers, step by step
            </span>
          </div>

          <div className={styles.libraryBadge}>
            <BookIcon size={15} />
            <span>
              {topics.length} local {topics.length === 1 ? "note" : "notes"}
            </span>
          </div>
        </header>

        <div
          ref={transcriptRef}
          className={styles.transcript}
          onScroll={handleTranscriptScroll}
        >
          {messages.length === 0 ? (
            <EmptyState onPrompt={handlePrompt} />
          ) : (
            <section
              className={styles.thread}
              aria-label="Conversation"
              aria-busy={isStreaming}
            >
              {messages.map((message) => (
                <ChatMessage
                  key={message.id}
                  message={message}
                  onRetry={retryAssistant}
                />
              ))}
            </section>
          )}
        </div>

        <Composer
          value={input}
          onChange={setInput}
          onSubmit={sendMessage}
          onStop={stopStreaming}
          isStreaming={isStreaming}
          maxLength={MAX_MESSAGE_LENGTH}
          textareaRef={composerRef}
        />

        <div
          className={styles.srOnly}
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          {announcement}
        </div>
      </main>
    </div>
  );
}
