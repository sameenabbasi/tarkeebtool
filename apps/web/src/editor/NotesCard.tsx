import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  type AttrMap,
  type Bank,
  blankEntry,
  classOf,
  type EntryUse,
  entryDifferences,
  entryFacts,
  entryUse,
  type FactPhrase,
  factName,
  hasArabic,
  type IsmEntry,
  type Op,
  type Part,
  type ParticleEntry,
  type VerbEntry,
} from '@tarkeeb/core';
import { Fragment, useEffect, useRef, useState } from 'react';
import { api, BANK_SLUG } from '../app/api.ts';
import studio from '../styles/instruments.module.css';
import { Button } from '../ui/Button.tsx';
import { Chip } from '../ui/Chip.tsx';
import { giveBack, panelEscape, useOpener } from '../ui/focus.ts';
import { Icon } from '../ui/Icon.tsx';
import { DUR, TOAST_HOLD, useLinger, useReducedMotion } from '../ui/motion.ts';
import { Sheet, SheetFooter, SheetHead, SheetScroll, sheetPanel } from '../ui/Sheet.tsx';
import { Toast } from '../ui/Toast.tsx';
import { cleanEntry, IsmForm, ParticleForm, VerbForm } from '../vocab/forms.tsx';
import type { CardSheet } from './Inspector.tsx';
import styles from './NotesCard.module.css';
import { useDoc, useUi } from './store.ts';
import { focusHome } from './vimRuntime.ts';

const BANK_NAME: Record<Bank, string> = { ism: 'Isms', fil: 'Verbs', harf: 'Particles' };
type Draft = IsmEntry | VerbEntry | ParticleEntry;

/** The bank a part's notes go to: by the root of its word class. */
export const bankOf = (p: Part): Bank | undefined =>
  p.type === 'ism' ? 'ism' : p.type === 'fiil' ? 'fil' : p.type === 'harf' ? 'harf' : undefined;

/**
 * Notes for the selected part, filed into the bank that matches its type (Notes frame). The link
 * between the part and its entry lives beside the analysis (vocab_occurrences), not inside it. On
 * a phone (`sheet`) it is a full-height modal sheet in one column, Save to vocab bank pinned at
 * its bottom, above the keyboard when it is up (mobile §2b.1, §4j, frame MobNotes).
 */
export function NotesCard({ part, bank, sheet }: { part: Part; bank: Bank; sheet?: CardSheet }) {
  const slug = BANK_SLUG[bank];
  const sentenceId = useDoc((s) => s.sentenceId);
  const note = useDoc((s) => s.vocab[part.id]);
  const segment = { id: part.id, text: part.text };
  const qc = useQueryClient();

  const existing = useQuery({
    queryKey: ['vocab', slug, note?.entryId],
    queryFn: () => api.vocabEntry(slug, note?.entryId as string),
    enabled: note !== undefined && note.bank === bank,
  });

  const [draft, setDraft] = useState<Draft>(() => blankEntry(bank, segment.text));
  const [saved, setSaved] = useState(false);

  // Start from the stored entry when the part is already in the bank — once, so a refetch
  // after our own save doesn't overwrite what is on screen. (The card is keyed by part.)
  const [loadedId, setLoadedId] = useState<string | null>(null);
  useEffect(() => {
    if (existing.data && existing.data.id !== loadedId) {
      setDraft(existing.data.entry);
      setLoadedId(existing.data.id);
    }
  }, [existing.data, loadedId]);

  const save = useMutation({
    mutationFn: async () => {
      if (!sentenceId) throw new Error('Open a sentence from a book to save words.');
      const entry = cleanEntry(draft);
      const occurrence = { sentenceId, nodeId: part.id };
      return note && note.bank === bank
        ? api.updateVocab(slug, note.entryId, entry as never, occurrence)
        : api.createVocab(slug, entry as never, occurrence);
    },
    onSuccess: ({ id }) => {
      setLoadedId(id);
      const { vocab, setVocab } = useDoc.getState();
      setVocab({ ...vocab, [part.id]: { bank, entryId: id } });
      void qc.invalidateQueries({ queryKey: ['vocab'] });
      setSaved(true);
    },
  });

  const change = (d: Draft) => {
    setDraft(d);
    setSaved(false);
  };

  // "Use this entry" (HANDOFF-sarf §5): the saved entry's facts, onto this word, by the learner's
  // own action only. Never on open, on save or on linking.
  const node = useDoc((s) => s.doc?.nodes[part.id]);
  const attrs = node && 'attrs' in node ? (node.attrs as AttrMap | undefined) : undefined;
  const cls = node && 'wordClass' in node ? node.wordClass : part.wordClass;
  const linked = note && note.bank === bank ? existing.data?.entry : undefined;
  const facts = linked ? entryFacts(linked) : {};
  const use = linked ? entryUse(part.id, cls, attrs, facts) : null;
  const differs = linked ? entryDifferences(cls, attrs, facts) : [];
  const using = useEntry(use);

  // Esc leaves a field, then closes the card; focus goes back to what opened it (the toolbar's
  // Notes, or the cursor for `m`). With focus inside, the editor's single keys don't fire.
  const opener = useOpener();
  const root = useRef<HTMLElement>(null);
  const close = () => {
    useUi.getState().toggleNotes(false);
    giveBack(opener, focusHome);
  };

  const where = note ? `In the ${BANK_NAME[bank]} bank` : `Files to the ${BANK_NAME[bank]} bank`;
  const chip = <Chip kind="type">{classOf(part.wordClass)?.ar ?? ''}</Chip>;
  const status = (
    <>
      {save.error && (
        <span role="alert" className={studio.failure}>
          <Icon name="alert" size={16} />
          {save.error.message}
        </span>
      )}
      {saved && !save.isPending && (
        <span role="status" className={styles.meta}>
          Saved
        </span>
      )}
    </>
  );
  const saveButton = (
    <Button
      variant="primary"
      className={sheet ? styles.save : undefined}
      disabled={save.isPending || !sentenceId}
      title={sentenceId ? undefined : 'Previews are read-only'}
      onClick={() => save.mutate()}
    >
      {save.isPending ? 'Saving…' : 'Save to vocab bank'}
    </Button>
  );
  const entryUseBlock = (using.shown || differs.length > 0) && (
    <div className={styles.use}>
      {using.shown && (
        <>
          <p className={styles.preview}>
            {use ? <Preview use={use} /> : 'The word has its entry’s facts.'}
          </p>
          <Button
            ref={using.button}
            variant="secondary"
            className={styles.useButton}
            aria-disabled={!use || undefined}
            aria-label={
              use
                ? `Use this entry: set ${use.count} ${use.count === 1 ? 'fact' : 'facts'}`
                : 'Use this entry: nothing to set'
            }
            onClick={using.apply}
          >
            Use this entry
          </Button>
        </>
      )}
      {differs.length > 0 && (
        <p className={styles.differs}>
          Differs from its entry:{' '}
          {differs.map((attr, i) => (
            <Fragment key={attr}>
              {i > 0 && ', '}
              <Named text={factName(attr)} />
            </Fragment>
          ))}
          .
        </p>
      )}
    </div>
  );
  const form = (
    <>
      {bank === 'ism' && <IsmForm value={draft as IsmEntry} onChange={change} />}
      {bank === 'fil' && <VerbForm value={draft as VerbEntry} onChange={change} />}
      {bank === 'harf' && <ParticleForm value={draft as ParticleEntry} onChange={change} />}
    </>
  );

  if (sheet) {
    return (
      <Sheet
        modal
        full
        side={sheet.side}
        state={sheet.state}
        className={studio.instruments}
        label={`Notes for ${segment.text}`}
        onDismiss={close}
      >
        {/* biome-ignore lint/a11y/noStaticElementInteractions: Esc in a field leaves it, then closes the card (panelEscape); the sheet around it is the dialog. */}
        <section
          ref={root}
          className={sheetPanel}
          tabIndex={-1}
          data-own-keys=""
          onKeyDown={(e) => panelEscape(e, root.current, close)}
        >
          <SheetHead
            kicker="Notes"
            title={segment.text}
            aside={chip}
            closeLabel="Close the notes"
            onClose={close}
          />
          <SheetScroll>
            <p className={styles.meta}>{where}.</p>
            {entryUseBlock}
            {form}
          </SheetScroll>
          <SheetFooter>
            {status}
            {saveButton}
          </SheetFooter>
        </section>
        {using.toast(true)}
      </Sheet>
    );
  }

  return (
    <section
      ref={root}
      aria-label={`Notes for ${segment.text}`}
      className={styles.card}
      tabIndex={-1}
      data-own-keys=""
      onKeyDown={(e) => panelEscape(e, root.current, close)}
    >
      <div className={styles.header}>
        <div className={styles.titleBlock}>
          <span className={styles.caption}>Notes</span>
          <div className={styles.titleRow}>
            <h2 lang="ar" className={styles.title}>
              {segment.text}
            </h2>
            {chip}
            <span className={styles.meta}>{where}</span>
          </div>
        </div>
        <div className={styles.actions}>
          {status}
          {saveButton}
        </div>
      </div>

      {entryUseBlock}
      {form}
      {using.toast(false)}
    </section>
  );
}

/** Text that may be Arabic (a fact the registry names only in Arabic), set as such. */
const Named = ({ text }: { text: string }) =>
  hasArabic(text) ? <span lang="ar">{text}</span> : text;

const Phrase = ({ p }: { p: FactPhrase }) => (
  <>
    {p.name && `${p.name} `}
    <Named text={p.value} />
  </>
);

/** "Sets: root ب ي ع · form (ض) · Transitive; replaces: Intransitive." */
function Preview({ use }: { use: EntryUse }) {
  const list = (ps: FactPhrase[]) =>
    ps.map((p, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: the phrases are positional.
      <Fragment key={i}>
        {i > 0 && ' · '}
        <Phrase p={p} />
      </Fragment>
    ));
  return (
    <>
      Sets: {list(use.sets)}
      {use.replaces.length > 0 && <>; replaces: {list(use.replaces)}</>}.
    </>
  );
}

/**
 * The button's life and its toast. The button shows while the entry has something to set and
 * stays after it is used (focus stays on it, §5), until the card closes; Undo in the toast
 * undoes that one step, only while it is still the last one.
 */
function useEntry(use: EntryUse | null) {
  const button = useRef<HTMLButtonElement>(null);
  const [used, setUsed] = useState(false);
  const [toast, setToast] = useState<{ op: Op; count: number; n: number } | null>(null);
  const [held, setHeld] = useState(false);
  const reduced = useReducedMotion();
  const shownToast = useLinger(toast, reduced ? 0 : DUR.fast);
  useEffect(() => {
    if (!toast || held) return;
    const t = window.setTimeout(() => setToast(null), TOAST_HOLD);
    return () => window.clearTimeout(t);
  }, [toast, held]);

  const apply = () => {
    if (!use) return;
    if (!useDoc.getState().apply(use.op)) return;
    setUsed(true);
    setToast((t) => ({ op: use.op, count: use.count, n: (t?.n ?? 0) + 1 }));
  };
  const undo = () => {
    const { past, undo } = useDoc.getState();
    if (toast && past.at(-1)?.op === toast.op) undo();
    setToast(null);
    setHeld(false);
    button.current?.focus();
  };
  const render = (phone: boolean) =>
    shownToast.value && (
      <Toast
        key={shownToast.value.n}
        place={phone ? 'bar' : undefined}
        state={shownToast.state}
        onHold={setHeld}
        action={{ label: 'Undo', onClick: undo }}
      >
        Applied {shownToast.value.count} {shownToast.value.count === 1 ? 'fact' : 'facts'}
      </Toast>
    );
  return { button, shown: use !== null || used, apply, toast: render };
}
