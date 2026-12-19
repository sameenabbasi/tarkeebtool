import {
  advisories,
  docStatus,
  irab,
  narrative,
  openAdvisories,
  progress,
  sarf,
  type View,
  writtenWords,
} from '@tarkeeb/core';
import { type ReactNode, useMemo, useRef } from 'react';
import { useSettings } from '../app/settings.ts';
import { AppearProvider } from '../render/appear.tsx';
import studio from '../styles/instruments.module.css';
import { Button } from '../ui/Button.tsx';
import { Chip } from '../ui/Chip.tsx';
import { Icon } from '../ui/Icon.tsx';
import { type ExportKind, ExportMenu } from './ExportMenu.tsx';
import { GeneratedText } from './GeneratedText.tsx';
import styles from './SentenceCard.module.css';
import type { GeneratedTab, SaveState } from './store.ts';

export interface SentenceCardProps {
  view: View;
  /** "Sentence 3": numbered within its section, as the toolbar says. */
  title: string;
  /** Word being split, shown in the header instead of the status. */
  splitting?: string | null;
  /** Autosave state; omitted for previews, which never save. */
  save?: SaveState;
  onRetrySave?: () => void;
  onExport: (kind: ExportKind) => Promise<void>;
  /** Named readings and the one shown (spec §10.1 views). */
  readingId?: string | null;
  onReading?: (id: string | null) => void;
  /** Relation arcs: drawn or hidden (spec §15.3). */
  relationsShown?: boolean;
  onRelations?: () => void;
  generated: GeneratedTab;
  onGenerated: (g: GeneratedTab) => void;
  /** The diagram. */
  children: ReactNode;
  /** A label change that cleared a previous choice. */
  notice?: ReactNode;
  /** Hint row under the diagram: the keys that apply now (which-key). */
  hint?: ReactNode;
  /** The cursor's mode pill (A · Vim), in the header. On a phone the header leaves out the pill,
   * readings, notes on fit, Relations and Export: the chip and ⋯ have them (mobile §3a). */
  mode?: ReactNode;
  /** The overview's button, at the header's end (phones only, mobile §3a). */
  overview?: ReactNode;
}

export function SentenceCard({
  view,
  title,
  splitting,
  save,
  onRetrySave,
  onExport,
  readingId = null,
  onReading,
  relationsShown = false,
  onRelations,
  generated,
  onGenerated,
  children,
  notice,
  hint,
  mode,
  overview,
}: SentenceCardProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const doc = view.doc;
  const status = docStatus(doc);
  const { labelled, parts } = progress(doc);
  const showGeneratedText = useSettings((s) => s.generatedText);
  const open = useMemo(() => openAdvisories(advisories(doc, view)), [doc, view]);
  const words = writtenWords(doc).length;
  const readings = Object.values(doc.readings ?? {});
  const relations = Object.keys(doc.relations).length;

  return (
    <AppearProvider>
      <section aria-label="Sentence analysis" data-leave="" className={`${styles.card} m-fade`}>
        <div className={styles.header}>
          <div className={styles.summary}>
            <div className={styles.heading}>
              <h1 ref={heading} tabIndex={-1} className={styles.title}>
                {title}
              </h1>
              <span className={styles.meta}>
                {words} {words === 1 ? 'word' : 'words'}
                {parts !== words && ` · ${parts} ${parts === 1 ? 'part' : 'parts'}`}
              </span>
            </div>
            <div className={styles.metrics}>
              {splitting ? (
                <span className={styles.statusText}>
                  Splitting{' '}
                  <bdi lang="ar" className={styles.statusAr}>
                    {splitting}
                  </bdi>
                </span>
              ) : (
                <Status status={status} labelled={labelled} total={parts} />
              )}
              {save && (
                <span aria-live="polite" className={styles.live}>
                  {save.state === 'saving' && <span className={styles.saveText}>Saving…</span>}
                  {save.state === 'saved' && (
                    <span className={`${styles.saveText} m-fade`}>
                      <Icon name="saved" size={16} strokeWidth={2} />
                      Saved
                    </span>
                  )}
                </span>
              )}
              {save?.state === 'error' && (
                <div className={styles.recovery}>
                  <span role="alert" className={studio.failure}>
                    <Icon name="alert" size={16} strokeWidth={2} />
                    <span>Not saved: {save.error}</span>
                  </span>
                  {onRetrySave && (
                    <Button
                      onClick={() => {
                        // Retry goes away when the save starts. Leave focus in the sentence card.
                        heading.current?.focus({ preventScroll: true });
                        onRetrySave();
                      }}
                    >
                      Retry save
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>
          <div className={styles.actions}>
            {mode}
            {readings.length > 0 && onReading && (
              <label className={`${styles.reading} ${styles.wideOnly}`}>
                <span className="visually-hidden">Reading</span>
                <select
                  lang="ar"
                  value={readingId ?? ''}
                  onChange={(e) => onReading(e.target.value || null)}
                  className={styles.readingSelect}
                >
                  {readings.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                  <option value="">Custom choices</option>
                </select>
              </label>
            )}
            {open.length > 0 && (
              <span
                className={`${styles.advisories} ${styles.wideOnly}`}
                title="Advisories: the registry's notes on fit. They never block."
              >
                <Icon name="info" size={16} strokeWidth={2} />
                {open.length} {open.length === 1 ? 'note' : 'notes'}
              </span>
            )}
            {relations > 0 && onRelations && (
              <Button
                variant="secondary"
                className={styles.wideOnly}
                aria-pressed={relationsShown}
                onClick={onRelations}
              >
                {relationsShown && <Icon name="check" size={16} strokeWidth={2} />}
                Relations ({relations})
              </Button>
            )}
            <ExportMenu onExport={onExport} className={styles.wideOnly} />
          </div>
          {overview && <div className={styles.overview}>{overview}</div>}
        </div>

        {children}
        {notice}
        {hint && <div className={styles.hint}>{hint}</div>}
        {showGeneratedText && <ReadingPanel view={view} tab={generated} onTab={onGenerated} />}
      </section>
    </AppearProvider>
  );
}

function ReadingPanel({
  view,
  tab,
  onTab,
}: {
  view: View;
  tab: GeneratedTab;
  onTab: (tab: GeneratedTab) => void;
}) {
  const text = useMemo(() => {
    const { doc } = view;
    const lines = irab(doc, view).filter((line) => line.body !== '.');
    return lines.length
      ? { irab: lines, narrative: narrative(doc, view), sarf: sarf(doc, view) }
      : null;
  }, [view]);

  return text && <GeneratedText {...text} tab={tab} onTab={onTab} />;
}

function Status({
  status,
  labelled,
  total,
}: {
  status: ReturnType<typeof docStatus>;
  labelled: number;
  total: number;
}) {
  if (status === 'complete') {
    return (
      <Chip
        kind="status"
        className="m-fade"
        title="Parts and required structure are filled in. This is not a grammar check."
      >
        <Icon name="group" size={16} strokeWidth={2} />
        Complete
      </Chip>
    );
  }
  if (status === 'not_started') return <span className={styles.statusText}>Not started</span>;
  return (
    <span className={styles.progress}>
      <span className={styles.wideOnly}>
        {labelled} of {total} parts labelled
      </span>
      {/* Phones: the shorter status of the card header (mobile §3a). */}
      <span className={styles.phoneOnly}>
        {labelled} of {total} parts
      </span>
      <span
        className={styles.track}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={labelled}
        aria-label="Parts labelled"
      >
        <span
          className={`${styles.fill} m-fill`}
          style={{ width: `${total ? (labelled / total) * 100 : 0}%` }}
        />
      </span>
    </span>
  );
}
