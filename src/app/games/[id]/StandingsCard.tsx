import Avatar from "@/components/ui/Avatar";
import styles from "./scorecard.module.css";

export interface StandingRow {
  id: string;
  name: string;
  avatar: string | null;
  /** The number the card ranks by. */
  value: number;
  /** Small lines under the value: last round's change, what the game earned. */
  notes?: Array<{ text: string; tone: "up" | "down" | "earned" }>;
  busted?: boolean;
}

/**
 * One ranked list for every in-between moment: the game score between rounds,
 * a game's final standings, and the season so far. The caller ranks the rows.
 */
export default function StandingsCard({ label, title, subtitle, rows, myId, crown = false, children }: {
  label: string;
  title: string;
  subtitle?: string;
  rows: StandingRow[];
  myId: string | null;
  /** Mark the leader as the winner (a finished game or season). */
  crown?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <section className="card p-5 mb-6" aria-label={label}>
      <h2 className="font-display text-2xl text-[var(--snow)]">{title}</h2>
      {subtitle && <p className="text-[var(--mist)]">{subtitle}</p>}
      <ol className={`${styles.standings} mt-2`}>
        {rows.map((row, i) => (
          <li key={row.id} data-me={row.id === myId || undefined} data-winner={crown && i === 0 || undefined}>
            <span className={styles.rank}>{crown && i === 0 ? <span aria-label="Winner">♛</span> : i + 1}</span>
            <Avatar src={row.avatar} name={row.name} size="sm" />
            <span className={styles.who}>
              <span>{row.name}{row.id === myId && " (you)"}</span>
              {row.busted && <small>Busted</small>}
            </span>
            <span className={styles.pts}>
              {row.value}
              {row.notes?.map((note) => (
                <small key={note.text} className={note.tone === "up" ? "!text-emerald-300" : note.tone === "down" ? "!text-red-300" : "!text-[var(--lamp)]"}>
                  {note.text}
                </small>
              ))}
            </span>
          </li>
        ))}
      </ol>
      {children}
    </section>
  );
}
