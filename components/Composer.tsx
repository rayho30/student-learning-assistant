"use client";

import {
  useEffect,
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { SendIcon, StopIcon } from "./Icons";
import styles from "./Composer.module.css";

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (message: string) => void;
  onStop: () => void;
  isStreaming: boolean;
  maxLength: number;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
}

export default function Composer({
  value,
  onChange,
  onSubmit,
  onStop,
  isStreaming,
  maxLength,
  textareaRef,
}: ComposerProps) {
  const nearLimit = value.length > maxLength * 0.85;
  const canSend = value.trim().length > 0 && !isStreaming;

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 176)}px`;
  }, [value, textareaRef]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (canSend) {
      onSubmit(value);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      if (canSend) {
        onSubmit(value);
      }
    }
  }

  return (
    <footer className={styles.composerArea}>
      <div className={styles.composerInner}>
        <form className={styles.composer} onSubmit={handleSubmit}>
          <textarea
            ref={textareaRef}
            className={styles.textarea}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask a question, request a quiz, or work through a problem..."
            rows={1}
            maxLength={maxLength}
            aria-label="Message the learning assistant"
            aria-describedby="composer-hint"
          />

          {isStreaming ? (
            <button
              type="button"
              className={`${styles.actionButton} ${styles.stopButton}`}
              onClick={onStop}
              aria-label="Stop generating"
              title="Stop generating"
            >
              <StopIcon size={16} />
            </button>
          ) : (
            <button
              type="submit"
              className={styles.actionButton}
              disabled={!canSend}
              aria-label="Send message"
              title="Send message"
            >
              <SendIcon size={18} />
            </button>
          )}
        </form>

        <div className={styles.metaRow}>
          <span id="composer-hint" className={styles.hint}>
            Enter to send <span aria-hidden="true">·</span> Shift+Enter for a
            new line
          </span>
          <span
            className={`${styles.counter} ${nearLimit ? styles.counterNear : ""}`}
          >
            {nearLimit ? `${value.length}/${maxLength}` : ""}
          </span>
        </div>
      </div>
    </footer>
  );
}
