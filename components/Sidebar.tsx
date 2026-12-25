"use client";

import { useEffect, useRef } from "react";
import { STARTER_PROMPTS } from "@/lib/starter-prompts";
import { BookIcon, CloseIcon, PlusIcon, SparkIcon } from "./Icons";
import styles from "./Sidebar.module.css";

interface SidebarProps {
  open: boolean;
  topics: string[];
  isBusy: boolean;
  onClose: () => void;
  onNewChat: () => void;
  onPrompt: (prompt: string) => void;
}

export default function Sidebar({
  open,
  topics,
  isBusy,
  onClose,
  onNewChat,
  onPrompt,
}: SidebarProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    const frame = window.requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });

    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  return (
    <aside
      id="study-sidebar"
      className={`${styles.sidebar} ${open ? styles.open : ""}`}
      aria-label="Study tools"
    >
      <div className={styles.brandRow}>
        <div className={styles.brand}>
          <span className={styles.brandMark}>
            <SparkIcon size={21} />
          </span>
          <div>
            <p className={styles.brandName}>Study Desk</p>
            <p className={styles.brandTag}>Learning assistant</p>
          </div>
        </div>

        <button
          ref={closeButtonRef}
          type="button"
          className={styles.closeButton}
          onClick={onClose}
          aria-label="Close study tools"
        >
          <CloseIcon size={18} />
        </button>
      </div>

      <button
        type="button"
        className={styles.newChatButton}
        onClick={onNewChat}
      >
        <PlusIcon size={18} />
        <span>New chat</span>
      </button>

      <nav className={styles.nav} aria-label="Study starters">
        <h2 className={styles.sectionLabel}>Start with</h2>
        <div className={styles.starterList}>
          {STARTER_PROMPTS.map((starter) => (
            <button
              key={starter.prompt}
              type="button"
              className={styles.starterButton}
              onClick={() => onPrompt(starter.prompt)}
              disabled={isBusy}
              title={
                isBusy ? "Wait for the current answer to finish" : undefined
              }
            >
              <span className={styles.starterKind}>{starter.kind}</span>
              <span className={styles.starterTitle}>{starter.title}</span>
            </button>
          ))}
        </div>
      </nav>

      <section className={styles.library} aria-labelledby="library-heading">
        <div className={styles.libraryHeader}>
          <h2 id="library-heading" className={styles.sectionLabel}>
            In your notes
          </h2>
          <span className={styles.count}>{topics.length}</span>
        </div>

        <ul className={styles.topicList}>
          {topics.map((topic, index) => (
            <li key={topic}>
              <button
                type="button"
                className={styles.topicButton}
                onClick={() => onPrompt(`Explain ${topic} in simple terms.`)}
                disabled={isBusy}
                title={
                  isBusy ? "Wait for the current answer to finish" : undefined
                }
              >
                <span className={styles.topicIndex}>
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span>{topic}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <div className={styles.footer}>
        <BookIcon size={16} />
        <p>
          Answers draw on your local notes when relevant, and clearly flag
          general knowledge otherwise.
        </p>
      </div>
    </aside>
  );
}
