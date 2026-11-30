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
import { type ReactNode, useMemo } from 'react';
import { AppearProvider } from '../render/appear.tsx';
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
  onExport,
  readingId = null,
  onReading,
  relationsShown = false,
  onRelations,
  generated,
  onGenerated,
  children,
  hint,
  mode,
  overview,
}: SentenceCardProps) {
  const doc = view.doc;
  const status = docStatus(doc);
  const { labelled, parts } = progress(doc);
  // A word with nothing labelled yet has nothing to say: its line is left out.
  const lines = useMemo(() => irab(doc, view).filter((l) => l.body !== '.'), [doc, view]);
  const story = useMemo(() => narrative(doc, view), [doc, view]);
  const forms = useMemo(() => sarf(doc, view), [doc, view]);
  const open = useMemo(() => openAdvisories(advisories(doc, view)), [doc, view]);
  const words = writtenWords(doc).length;
  const readings = Object.values(doc.readings ?? {});
  const relations = Object.keys(doc.relations).length;

  return (
    <AppearProvider>
      <section aria-label="Sentence analysis" data-leave="" className={`${styles.card} m-fade`}>
        <div className={styles.header}>
          <div className={styles.heading}>
            <h1 className={styles.title}>{title}</h1>
            <span className={styles.meta}>
              {words} {words === 1 ? 'word' : 'words'}
              {parts !== words && ` · ${parts} ${parts === 1 ? 'part' : 'parts'}`}
            </span>
          </div>
          <div className={styles.actions}>
            {mode}
            {save?.state === 'error' ? (
              <span role="alert" className={styles.error}>
                Not saved: {save.error}
              </span>
            ) : (
              save && (
                <span aria-live="polite" className={styles.live}>
                  {save.state === 'saving' && <span className={styles.saveText}>Saving…</span>}
                  {save.state === 'saved' && (
                    <span className={`${styles.saveText} m-fade`}>
                      <Icon name="check" size={16} strokeWidth={2} />
                      Saved
                    </span>
                  )}
                </span>
              )
            )}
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
                Relations ({relations})
              </Button>
            )}
            {splitting ? (
              <span className={styles.statusText}>
                Splitting{' '}
                <span lang="ar" className={styles.statusAr}>
                  {splitting}
                </span>
              </span>
            ) : (
              <Status status={status} labelled={labelled} total={parts} />
            )}
            <ExportMenu onExport={onExport} className={styles.wideOnly} />
          </div>
          {overview && <div className={styles.overview}>{overview}</div>}
        </div>

        {children}
        {hint && <div className={styles.hint}>{hint}</div>}
        {/* Growth rule: the generated text is the last layer; it appears with the first role. */}
        {lines.length > 0 && (
          <GeneratedText
            irab={lines}
            narrative={story}
            sarf={forms}
            tab={generated}
            onTab={onGenerated}
          />
        )}
      </section>
    </AppearProvider>
  );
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
      <Chip kind="status" className="m-fade">
        <Icon name="check" size={16} strokeWidth={2.5} />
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
