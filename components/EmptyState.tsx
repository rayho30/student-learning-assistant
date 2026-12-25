import { STARTER_PROMPTS } from "@/lib/starter-prompts";
import { ArrowRightIcon, SparkIcon } from "./Icons";
import styles from "./EmptyState.module.css";

interface EmptyStateProps {
  onPrompt: (prompt: string) => void;
}

export default function EmptyState({ onPrompt }: EmptyStateProps) {
  return (
    <section className={styles.emptyState} aria-labelledby="empty-heading">
      <div className={styles.inner}>
        <p className={styles.eyebrow}>
          <SparkIcon size={15} />
          <span>Your study desk</span>
        </p>

        <h1 id="empty-heading" className={styles.title}>
          What are we <span>learning</span> today?
        </h1>

        <p className={styles.lead}>
          Ask a question, work through a problem, or turn a topic into a quick
          quiz. Answers stay grounded in your local notes when they can.
        </p>

        <div className={styles.grid}>
          {STARTER_PROMPTS.map((starter) => (
            <button
              key={starter.prompt}
              type="button"
              className={styles.card}
              onClick={() => onPrompt(starter.prompt)}
            >
              <span className={styles.kind}>{starter.kind}</span>
              <span className={styles.cardTitle}>{starter.title}</span>
              <span className={styles.action}>
                Try this
                <ArrowRightIcon size={15} />
              </span>
            </button>
          ))}
        </div>

        <p className={styles.hint}>Or ask anything in your own words below.</p>
      </div>
    </section>
  );
}
