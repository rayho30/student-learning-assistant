"use client";

import { useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  buildAnswerPdfFileName,
  exportAnswerPdf,
} from "@/lib/answer-pdf";
import type { RetrievedReference } from "@/lib/types";
import {
  BookIcon,
  CheckIcon,
  ChevronIcon,
  CopyIcon,
  DownloadIcon,
  InfoIcon,
  RefreshIcon,
  SparkIcon,
} from "./Icons";
import styles from "./ChatMessage.module.css";

export type UiMessageStatus = "streaming" | "done" | "error" | "stopped";

export interface UiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  references?: RetrievedReference[];
  status?: UiMessageStatus;
  error?: string;
}

interface ChatMessageProps {
  message: UiMessage;
  onRetry: (assistantId: string) => void;
}

export default function ChatMessage({ message, onRetry }: ChatMessageProps) {
  if (message.role === "user") {
    return (
      <div className={`${styles.row} ${styles.userRow}`}>
        <div className={styles.userBubble}>{message.content}</div>
      </div>
    );
  }

  return <AssistantMessage message={message} onRetry={onRetry} />;
}

function AssistantMessage({ message, onRetry }: ChatMessageProps) {
  const [copied, setCopied] = useState(false);
  const [exportState, setExportState] = useState<
    "idle" | "exporting" | "error"
  >("idle");
  const answerCardRef = useRef<HTMLDivElement>(null);
  const isStreaming = message.status === "streaming";
  const hasContent = message.content.trim().length > 0;
  const references = message.references;
  const canCopy =
    hasContent && (message.status === "done" || message.status === "stopped");
  const isExporting = exportState === "exporting";

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  async function handleDownload() {
    const element = answerCardRef.current;
    if (!element || isExporting) return;

    setExportState("exporting");

    try {
      await exportAnswerPdf(element, {
        fileName: buildAnswerPdfFileName(),
      });
      setExportState("idle");
    } catch {
      setExportState("error");
    }
  }

  return (
    <article
      className={`${styles.row} ${styles.assistantRow}`}
      aria-label="Study Desk response"
    >
      <div className={styles.avatar} aria-hidden="true">
        <SparkIcon size={17} />
      </div>

      <div className={styles.assistantBody}>
        <div className={styles.assistantMeta}>
          <span className={styles.assistantName}>Study Desk</span>
          <span className={styles.assistantRole}>Learning assistant</span>
          {isStreaming ? (
            <span className={styles.answering}>
              <span className={styles.pulseDot} aria-hidden="true" />
              Answering
            </span>
          ) : null}
        </div>

        {hasContent || isStreaming ? (
          <div ref={answerCardRef} className={styles.answerCard}>
            {hasContent ? (
              <div className={styles.markdown}>
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    a: ({ href, children }) => (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {children}
                      </a>
                    ),
                  }}
                >
                  {message.content}
                </ReactMarkdown>
              </div>
            ) : (
              <div className={styles.thinking}>
                <span className={styles.dots} aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                <span>Looking through your notes…</span>
              </div>
            )}
          </div>
        ) : null}

        {references && references.length > 0 ? (
          <Sources references={references} />
        ) : null}

        {message.status === "done" &&
        references !== undefined &&
        references.length === 0 ? (
          <NoSourcesNote />
        ) : null}

        {canCopy ? (
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.ghostButton}
              onClick={handleCopy}
              aria-label={copied ? "Answer copied" : "Copy answer"}
            >
              {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
              <span>{copied ? "Copied" : "Copy answer"}</span>
            </button>

            <button
              type="button"
              className={`${styles.ghostButton} ${styles.downloadButton}`}
              onClick={handleDownload}
              disabled={isExporting}
              aria-label={isExporting ? "Preparing PDF" : "Download answer as PDF"}
              aria-busy={isExporting}
            >
              <DownloadIcon size={14} />
              <span>{isExporting ? "Preparing…" : "Download PDF"}</span>
            </button>

            {exportState === "error" ? (
              <span className={styles.actionError} role="alert">
                Couldn’t create the PDF. Please try again.
              </span>
            ) : null}
          </div>
        ) : null}

        {message.status === "error" ? (
          <div className={styles.errorCard} role="alert">
            <div className={styles.errorCopy}>
              <strong>That answer didn’t finish.</strong>
              <span>
                {message.error ?? "Something went wrong. Please try again."}
              </span>
            </div>
            <button
              type="button"
              className={styles.retryButton}
              onClick={() => onRetry(message.id)}
            >
              <RefreshIcon size={14} />
              <span>Try again</span>
            </button>
          </div>
        ) : null}

        {message.status === "stopped" ? (
          <div className={styles.stoppedRow}>
            <span>Response stopped before it finished.</span>
            <button
              type="button"
              className={styles.retryButton}
              onClick={() => onRetry(message.id)}
            >
              <RefreshIcon size={14} />
              <span>Regenerate</span>
            </button>
          </div>
        ) : null}
      </div>
    </article>
  );
}

function Sources({ references }: { references: RetrievedReference[] }) {
  return (
    <div className={styles.sources}>
      <div className={styles.sourcesHeader}>
        <BookIcon size={14} />
        <span>From your notes</span>
        <span className={styles.sourceCount}>
          {references.length} {references.length === 1 ? "source" : "sources"}
        </span>
      </div>

      <ul className={styles.sourceList}>
        {references.map((reference, index) => (
          <li key={reference.topic}>
            <details className={styles.source}>
              <summary className={styles.sourceSummary}>
                <span className={styles.sourceNumber}>{index + 1}</span>
                <span className={styles.sourceTopic}>{reference.topic}</span>
                <ChevronIcon size={15} className={styles.sourceChevron} />
              </summary>
              <p className={styles.sourceContent}>{reference.content}</p>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}

function NoSourcesNote() {
  return (
    <div className={styles.generalNote}>
      <InfoIcon size={15} />
      <p>
        No local notes matched this question, so this answer relies on general
        knowledge.
      </p>
    </div>
  );
}
