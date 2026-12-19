import { type CSSProperties, type ReactNode, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router';
import { backTarget } from '../app/lastSentence.ts';
import shell from '../app/Shell.module.css';
import { BackPageHeader } from '../ui/PageHeader.tsx';
import { type ChangeKind, DEPLOYS, type Deploy } from './deploys.ts';
import { markSeen, newSince, seenId } from './seen.ts';
import styles from './WhatsNewPage.module.css';

const KIND: Record<ChangeKind, string> = { added: 'Added', improved: 'Improved', fixed: 'Fixed' };

/** "27 November 2026". The date is a calendar day, so it is read and shown in UTC. */
const day = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const formatDay = (date: string) => day.format(new Date(`${date}T00:00:00Z`));

/** Runs of Arabic (harakat included) within the English text, words joined by spaces. */
const ARABIC = /(\p{scx=Arabic}+(?:\s+\p{scx=Arabic}+)*)/u;

/** Arabic inside a change gets its own font and direction (`lang`, `dir`), as everywhere. */
function withArabic(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let at = 0;
  // split() with a capturing group alternates: English, Arabic, English…
  text.split(ARABIC).forEach((run, n) => {
    out.push(
      n % 2 === 1 ? (
        <span key={at} lang="ar" dir="rtl" className={styles.ar}>
          {run}
        </span>
      ) : (
        run
      ),
    );
    at += run.length;
  });
  return out;
}

/** Entrance order, as on the Library: each card waits one stagger (capped). */
const step = (i: number) => ({ '--i': Math.min(i, 4) }) as CSSProperties;

/**
 * What's new: each deploy learners would notice, newest first (`deploys.ts`). Deploys newer than
 * the one this browser last showed carry a "New" pill for this visit; opening the page marks the
 * newest as seen, which clears the Library's dot.
 */
export function WhatsNewPage() {
  const location = useLocation();
  const back = backTarget(location.state);
  // Read once, before this visit marks the newest as seen, so the pills last until the next visit.
  const [seen] = useState(seenId);
  const fresh = useMemo(() => newSince(DEPLOYS, seen), [seen]);
  useEffect(() => {
    if (DEPLOYS[0]) markSeen(DEPLOYS[0].id);
  }, []);

  return (
    <>
      <BackPageHeader back={back} title="What’s new" />
      <main className={`${shell.workspace} m-fade`}>
        <div className={styles.column}>
          <p className={`${styles.lede} ${styles.enter} m-line`} style={step(0)}>
            What changed in each update to Tarkeeb, newest first.
          </p>
          {DEPLOYS.map((d, i) => (
            <DeployCard key={d.id} deploy={d} fresh={fresh.has(d.id)} style={step(i + 1)} />
          ))}
        </div>
      </main>
    </>
  );
}

function DeployCard({
  deploy,
  fresh,
  style,
}: {
  deploy: Deploy;
  fresh: boolean;
  style: CSSProperties;
}) {
  const headingId = `deploy-${deploy.id}`;
  return (
    <section
      aria-labelledby={headingId}
      className={`${styles.card} ${styles.enter} m-line`}
      style={style}
    >
      <div className={styles.meta}>
        <time dateTime={deploy.date} className={styles.date}>
          {formatDay(deploy.date)}
        </time>
        {fresh && <span className={styles.newPill}>New</span>}
      </div>
      <h2 id={headingId} className={styles.title}>
        {deploy.title}
      </h2>
      <ul className={styles.changes}>
        {deploy.changes.map((c) => (
          <li key={c.text} className={styles.change}>
            <span className={styles.kind}>{KIND[c.kind]}</span>
            <span className={styles.text}>{withArabic(c.text)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
