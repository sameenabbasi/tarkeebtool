import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  babLabel,
  babOf,
  blankEntry,
  factNameAr,
  hasArabic,
  type IsmEntry,
  type ParticleEntry,
  type RecordedFact,
  recordedFacts,
  stripMarks,
  type VerbEntry,
} from '@tarkeeb/core';
import { Fragment, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useParams } from 'react-router';
import { api, type BankSlug, type EntryTypes, type SeenIn, type VocabRecord } from '../app/api.ts';
import { backTarget } from '../app/lastSentence.ts';
import shell from '../app/Shell.module.css';
import { ariaKeys } from '../editor/keymap.ts';
import { usePlaceOf } from '../library/books.ts';
import { Appear, AppearProvider } from '../render/appear.tsx';
import { Button, buttonClass } from '../ui/Button.tsx';
import { useCompact, useTouch } from '../ui/breakpoints.ts';
import { download } from '../ui/download.ts';
import { giveBack, panelEscape, useOpener } from '../ui/focus.ts';
import { Icon } from '../ui/Icon.tsx';
import { DUR, ROW_EXIT, useExitList, usePresence, useReducedMotion } from '../ui/motion.ts';
import { rovingKey, searchFieldKey, useSlashToSearch } from '../ui/roving.ts';
import { Tabs } from '../ui/Tabs.tsx';
import { Toast } from '../ui/Toast.tsx';
import { BabTables } from './BabTables.tsx';
import { cleanEntry, IsmForm, ParticleForm, VerbForm, verbForm } from './forms.tsx';
import { useDeferredRemove } from './useDeferredRemove.ts';
import styles from './VocabPage.module.css';

const BANKS: { id: BankSlug; label: string; ar: string; kind: string; kindAr: string }[] = [
  { id: 'isms', label: 'Isms', ar: 'أسماء', kind: 'Ism', kindAr: 'اسم' },
  { id: 'verbs', label: 'Verbs', ar: 'أفعال', kind: 'Verb', kindAr: 'فعل' },
  { id: 'particles', label: 'Particles', ar: 'حروف', kind: 'Particle', kindAr: 'حرف' },
];

/** A new entry: nothing filled in, no fact recorded (core `blankEntry`). */
const BANK_KIND = { isms: 'ism', verbs: 'fil', particles: 'harf' } as const;
const blank = (bank: BankSlug) => blankEntry(BANK_KIND[bank]) as EntryTypes[BankSlug];

/** An entry's recorded facts, but its verb form (the Form column says that). */
const factsOf = (e: EntryTypes[BankSlug]) => recordedFacts(e.facts, { except: ['attr/verb_form'] });

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** A recorded fact's reading: the Arabic (as Arabic), then the course's English if any. */
function FactValue({ fact }: { fact: RecordedFact }) {
  return (
    <>
      <span lang={hasArabic(fact.ar) ? 'ar' : undefined} className={styles.factAr}>
        {fact.ar}
      </span>
      {fact.en && ` · ${fact.en}`}
    </>
  );
}

const NEW = 'new';
const norm = (s: string) => stripMarks(s).toLowerCase();

const rowKey = (r: { id: string }) => r.id;

function haystack(bank: BankSlug, e: EntryTypes[BankSlug]): string {
  if (bank === 'isms') {
    const i = e as IsmEntry;
    return [i.singular, ...i.soundPlurals, ...i.brokenPlurals, i.english, i.root.join('')].join(
      ' ',
    );
  }
  if (bank === 'verbs') {
    const v = e as VerbEntry;
    return [v.past, v.present, ...v.masdars, v.english, v.root.join('')].join(' ');
  }
  const p = e as ParticleEntry;
  return [p.particle, p.meaning].join(' ');
}

const headword = (bank: BankSlug, e: EntryTypes[BankSlug]) =>
  bank === 'isms'
    ? (e as IsmEntry).singular
    : bank === 'verbs'
      ? (e as VerbEntry).past
      : (e as ParticleEntry).particle;

const downloadJson = (name: string, data: unknown) =>
  download(name, `${JSON.stringify(data, null, 2)}\n`, 'application/json');

export function VocabPage() {
  const { bank: raw = 'isms' } = useParams();
  if (!BANKS.some((b) => b.id === raw)) return <Navigate replace to="/vocab/isms" />;
  return <Bank key={raw} bank={raw as BankSlug} />;
}

function Bank({ bank }: { bank: BankSlug }) {
  const meta = BANKS.find((b) => b.id === bank) as (typeof BANKS)[number];
  const [query, setQuery] = useState('');
  // Search first: the bank's search has focus when the page opens (each bank remounts); `/` comes
  // back to it from anywhere on the page. Not on touch: there a search takes focus only when tapped,
  // or the phone's keyboard would cover the bank (docs/decisions.md, "Phones and touch").
  const searchRef = useRef<HTMLInputElement>(null);
  const touch = useTouch();
  useEffect(() => {
    if (!touch) searchRef.current?.focus({ preventScroll: true });
  }, [touch]);
  useSlashToSearch(searchRef);
  const listRef = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  // At phone width the table is cards, and an entry opens under its card, only when asked.
  const compact = useCompact();
  const list = useQuery({ queryKey: ['vocab', bank], queryFn: () => api.vocab(bank) });
  const counts = useQuery({ queryKey: ['vocab', 'counts'], queryFn: api.vocabCounts });
  // The bank tabs carry the router state on, so Back keeps going where it went.
  const { state: routerState } = useLocation();
  const back = backTarget(routerState);
  const removal = useDeferredRemove(bank);
  const removing = removal.pending?.id;
  const reduced = useReducedMotion();
  // The message plays its exit (Undo, or the countdown ends) with its last text (§5d row 26).
  const toast = usePresence(removal.pending !== null, reduced ? 0 : DUR.fast);
  const lastRemoved = useRef(removal.pending);
  if (removal.pending) lastRemoved.current = removal.pending;

  // Entries waiting to be removed are already gone from view.
  const visible = useMemo(
    () => (list.data ?? []).filter((r) => r.id !== removing),
    [list.data, removing],
  );
  const rows = useMemo(() => {
    const q = norm(query.trim());
    return visible.filter((r) => !q || norm(haystack(bank, r.entry)).includes(q));
  }, [visible, query, bank]);
  // A removed entry fades, then its row closes (§5d row 30); filtering just hides rows.
  const shownList = useExitList(rows, rowKey, reduced ? 0 : ROW_EXIT, (r) => r.id === removing);
  const shown = shownList.map((s) => s.item);
  const exiting = new Set(shownList.filter((s) => s.exiting).map((s) => s.key));

  // Open the first entry by default, as in the frames, until the learner closes one (Esc or ×):
  // then the panel stays closed, or closing the first entry would open it again at once. Not on a
  // phone: there the entry opens under its card when the learner taps Edit.
  const closedByLearner = useRef(false);
  useEffect(() => {
    if (compact || closedByLearner.current || selected !== null || !visible[0]) return;
    setSelected(visible[0].id);
  }, [visible, selected, compact]);

  const current = selected === NEW ? null : (visible.find((r) => r.id === selected) ?? null);

  // The list's entries, in order (the word buttons, or the particle cards).
  const entries = () => [
    ...(listRef.current?.querySelectorAll<HTMLElement>('[data-entry]:not([aria-hidden])') ?? []),
  ];
  const toList = (where: 'first' | 'current') => {
    const all = entries();
    const to =
      (where === 'current' && all.find((el) => el.dataset.entry === selected)) || all[0] || null;
    to?.focus();
    return !!to;
  };
  // ↑ ↓ (j k) through the entries; h l too in the particles grid (right to left). Up from the
  // first row goes back to the search.
  const onListKey = (e: React.KeyboardEvent) => {
    const all = entries();
    if (!(e.target as HTMLElement).hasAttribute('data-entry')) return;
    const particles = bank === 'particles';
    if (rovingKey(e, all, { rtl: particles, vertical: !particles })) return;
    if ((e.key === 'ArrowUp' || e.code === 'KeyK') && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      searchRef.current?.focus();
    }
  };

  const panel = (current || selected === NEW) && (
    <DetailPanel
      key={current?.id ?? NEW}
      bank={bank}
      record={current}
      onClose={() => {
        closedByLearner.current = true;
        setSelected(null);
      }}
      onGone={() => {
        // The entry's own row, else the search.
        const row = entries().find((el) => el.dataset.entry === current?.id);
        (row ?? searchRef.current)?.focus();
      }}
      onSaved={(id) => setSelected(id)}
      onRemove={(id, title) => {
        removal.remove(id, title);
        setSelected(null);
        // Its row is gone: focus goes to the search (Undo waits in the message).
        searchRef.current?.focus();
      }}
    />
  );

  return (
    <>
      <header className={styles.bar}>
        <Link to={back.href} className={buttonClass('toolbar', false, styles.back)}>
          <Icon name="back" />
          {back.label}
        </Link>
        <div className={styles.titleBlock}>
          <span className={styles.bookTitle}>{back.bookTitle}</span>
          <h1 className={styles.pageTitle}>Vocab bank</h1>
        </div>
        <div className={styles.tools}>
          <label className={styles.search}>
            <Icon name="search" />
            <span className="visually-hidden">Search the vocab bank</span>
            <input
              ref={searchRef}
              type="search"
              placeholder="Word, root or English"
              aria-keyshortcuts={ariaKeys('search')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => searchFieldKey(e, query, () => setQuery(''), toList)}
            />
          </label>
          <Button
            variant="toolbar"
            iconOnly
            aria-label="Export vocab bank"
            title={`Download the ${meta.label.toLowerCase()} as JSON`}
            icon={<Icon name="download" />}
            disabled={!list.data}
            onClick={() => downloadJson(`vocab-${bank}.json`, list.data)}
          />
        </div>
      </header>
      <main className={`${shell.workspace} m-fade`}>
        <div className={styles.page}>
          <Tabs
            label="Vocab banks"
            className={styles.banks}
            value={bank}
            items={BANKS.map((b) => ({
              id: b.id,
              label: b.label,
              labelAr: b.ar,
              count: (counts.data?.[b.id] ?? 0) - (b.id === bank && removing ? 1 : 0),
              href: `/vocab/${b.id}`,
              state: routerState,
            }))}
          />
          {list.error ? (
            <p className={shell.message}>Could not load the bank: {list.error.message}</p>
          ) : (
            // New rows rise in; the rows already there on load don't (§5d row 30).
            <AppearProvider ready={!list.isPending}>
              {/* biome-ignore lint/a11y/noStaticElementInteractions: ↑ ↓ (j k) move along the entries. */}
              <div ref={listRef} className={styles.layout} onKeyDown={onListKey}>
                {bank === 'particles' ? (
                  <ParticleGrid
                    rows={shown as VocabRecord<'particles'>[]}
                    exiting={exiting}
                    selected={selected}
                    onSelect={setSelected}
                  />
                ) : compact ? (
                  <EntryCards
                    bank={bank}
                    rows={shown}
                    exiting={exiting}
                    loading={list.isPending}
                    query={query}
                    selected={selected}
                    onSelect={setSelected}
                    addLabel={`Add ${meta.kind.toLowerCase()}`}
                    panel={panel}
                  />
                ) : (
                  <EntryTable
                    bank={bank}
                    rows={shown}
                    exiting={exiting}
                    loading={list.isPending}
                    query={query}
                    selected={selected}
                    onSelect={setSelected}
                    addLabel={`Add ${meta.kind.toLowerCase()}`}
                  />
                )}
                {(bank === 'particles' || !compact) && panel}
              </div>
            </AppearProvider>
          )}
        </div>
      </main>
      {toast.mounted && lastRemoved.current && (
        <Toast
          state={toast.state}
          onHold={removal.hold}
          action={{ label: 'Undo', onClick: removal.undo }}
        >
          Removed{' '}
          <span lang="ar" className={styles.toastAr}>
            {lastRemoved.current.title}
          </span>{' '}
          from the {meta.label.toLowerCase()}
        </Toast>
      )}
      {removal.error && (
        <Toast action={{ label: 'Dismiss', onClick: removal.dismissError }}>{removal.error}</Toast>
      )}
    </>
  );
}

/* ---------- Table (isms, verbs) ---------- */

function EntryTable(p: {
  bank: BankSlug;
  rows: VocabRecord<BankSlug>[];
  exiting: Set<string>;
  loading: boolean;
  query: string;
  selected: string | null;
  onSelect: (id: string) => void;
  addLabel: string;
}) {
  const verbs = p.bank === 'verbs';
  const head = (en: string, ar?: string) => (
    <th scope="col">
      {en}
      {ar && (
        <>
          {' '}
          <span lang="ar" className={styles.thAr}>
            {ar}
          </span>
        </>
      )}
    </th>
  );
  const dash = (
    <>
      <span aria-hidden="true" className={styles.none}>
        —
      </span>
      <span className="visually-hidden">none</span>
    </>
  );
  const ar = (v: string, cls = styles.cellAr) => (
    <td lang="ar" dir="rtl" className={cls}>
      {v}
    </td>
  );
  const list = (vs: string[]) => (vs.length ? ar(vs.join('، ')) : <td>{dash}</td>);
  // The recorded facts, Arabic only (the full pairs in the title and in the entry).
  const facts = (e: EntryTypes[BankSlug]) => {
    const fs = factsOf(e);
    if (fs.length === 0) return <td>{dash}</td>;
    return (
      <td className={styles.cellFacts} title={fs.map((f) => `${f.name}: ${f.value}`).join('\n')}>
        {fs.map((f) => (
          <span key={f.attr} lang={hasArabic(f.ar) ? 'ar' : undefined} dir="auto">
            {f.ar}
          </span>
        ))}
      </td>
    );
  };
  const columns = verbs ? 8 : 7;

  return (
    <section aria-label={verbs ? 'Verbs' : 'Isms'} className={styles.listCard}>
      <div className={styles.tableScroll}>
        <table className={styles.table}>
          <thead>
            <tr>
              {verbs ? (
                <>
                  {head('Past', 'الماضي')}
                  {head('Present / future', 'المضارع')}
                  {head('Source noun', 'المصدر')}
                  {head('Form', 'الوزن')}
                </>
              ) : (
                <>
                  {head('Word', 'المفرد')}
                  {head('Sound plural', 'جمع سالم')}
                  {head('Broken plural', 'جمع تكسير')}
                </>
              )}
              {head('English')}
              {head('Root', 'الجذر')}
              {head('Facts')}
              {head('Seen in')}
            </tr>
          </thead>
          <tbody>
            {p.rows.map((r) => {
              const e = r.entry;
              return (
                <Appear
                  as="tr"
                  cls="m-rise"
                  key={r.id}
                  {...(p.exiting.has(r.id) ? { 'data-exit': '', 'aria-hidden': true } : {})}
                  aria-selected={r.id === p.selected}
                  onClick={() => p.onSelect(r.id)}
                >
                  <td lang="ar" dir="rtl" className={styles.cellStrong}>
                    <button
                      type="button"
                      className={styles.cellWord}
                      data-entry={r.id}
                      onClick={() => p.onSelect(r.id)}
                    >
                      {headword(p.bank, e)}
                    </button>
                  </td>
                  {verbs ? (
                    <>
                      {(e as VerbEntry).present ? ar((e as VerbEntry).present) : <td>{dash}</td>}
                      {list((e as VerbEntry).masdars)}
                      <td>
                        <FormCell verb={e as VerbEntry} short />
                      </td>
                    </>
                  ) : (
                    <>
                      {list((e as IsmEntry).soundPlurals)}
                      {list((e as IsmEntry).brokenPlurals)}
                    </>
                  )}
                  <td>{(e as IsmEntry).english || dash}</td>
                  {(e as IsmEntry).root.length ? (
                    ar((e as IsmEntry).root.join(' '), styles.cellRoot)
                  ) : (
                    <td>{dash}</td>
                  )}
                  {facts(e)}
                  <td className={styles.seenLink}>
                    {r.seenIn[0] ? (
                      <SeenLink seen={r.seenIn[0]} more={r.seenIn.length - 1} />
                    ) : (
                      dash
                    )}
                  </td>
                </Appear>
              );
            })}
            {!p.loading && p.rows.length === 0 && (
              <tr className={styles.empty}>
                <td colSpan={columns}>
                  {p.query
                    ? `Nothing matches “${p.query}”.`
                    : 'Nothing here yet. Save a word from Notes in the editor.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className={styles.listFooter}>
        <p className={styles.muted}>Words arrive here from Notes in the editor.</p>
        <Button variant="secondary" icon={<Icon name="plus" />} onClick={() => p.onSelect(NEW)}>
          {p.addLabel}
        </Button>
      </div>
    </section>
  );
}

/* ---------- Cards (isms, verbs) at phone width: one card per entry (mobile §3b) ---------- */

function EntryCards(p: {
  bank: BankSlug;
  rows: VocabRecord<BankSlug>[];
  exiting: Set<string>;
  loading: boolean;
  query: string;
  selected: string | null;
  onSelect: (id: string) => void;
  addLabel: string;
  /** The open entry: under its card, or after Add for a new one. */
  panel: ReactNode;
}) {
  const verbs = p.bank === 'verbs';
  const ar = (v: string) => (
    <span lang="ar" dir="rtl" className={styles.factAr}>
      {v}
    </span>
  );
  const facts = (r: VocabRecord<BankSlug>): [string, ReactNode][] => {
    const root = (r.entry as IsmEntry).root;
    const own: [string, ReactNode][] = verbs
      ? [
          [
            'Present / future',
            (r.entry as VerbEntry).present && ar((r.entry as VerbEntry).present),
          ],
          [
            'Source noun',
            (r.entry as VerbEntry).masdars.length > 0 &&
              ar((r.entry as VerbEntry).masdars.join('، ')),
          ],
          [
            'Form',
            verbForm(r.entry as VerbEntry) && <FormCell key="form" verb={r.entry as VerbEntry} />,
          ],
        ]
      : [
          [
            'Sound plural',
            (r.entry as IsmEntry).soundPlurals.length > 0 &&
              ar((r.entry as IsmEntry).soundPlurals.join('، ')),
          ],
          [
            'Broken plural',
            (r.entry as IsmEntry).brokenPlurals.length > 0 &&
              ar((r.entry as IsmEntry).brokenPlurals.join('، ')),
          ],
        ];
    return [
      ...own,
      ['Root', root.length > 0 && ar(root.join(' '))],
      ...factsOf(r.entry).map((f): [string, ReactNode] => [
        capital(f.name),
        <FactValue key={f.attr} fact={f} />,
      ]),
      [
        'Seen in',
        r.seenIn[0] && <SeenLink key="seen" seen={r.seenIn[0]} more={r.seenIn.length - 1} />,
      ],
    ].filter(([, v]) => v) as [string, ReactNode][];
  };

  return (
    <section aria-label={verbs ? 'Verbs' : 'Isms'} className={styles.cards}>
      {p.rows.map((r) => {
        const word = headword(p.bank, r.entry);
        return (
          <Fragment key={r.id}>
            <Appear
              as="div"
              cls="m-rise"
              {...(p.exiting.has(r.id) ? { 'data-exit': '', 'aria-hidden': true } : {})}
              className={styles.entryCard}
              data-selected={r.id === p.selected || undefined}
            >
              <div className={styles.cardHead}>
                <span className={styles.cardEn}>{(r.entry as IsmEntry).english}</span>
                <span lang="ar" dir="rtl" className={styles.cardWord}>
                  {word}
                </span>
              </div>
              <dl className={styles.facts}>
                {facts(r).map(([k, v]) => (
                  <Fragment key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </Fragment>
                ))}
              </dl>
              <Button
                variant="text"
                className={styles.cardEdit}
                data-entry={r.id}
                aria-label={`Edit ${word}`}
                aria-expanded={r.id === p.selected}
                onClick={() => p.onSelect(r.id)}
              >
                Edit
              </Button>
            </Appear>
            {r.id === p.selected && p.panel}
          </Fragment>
        );
      })}
      {!p.loading && p.rows.length === 0 && (
        <p className={styles.muted}>
          {p.query
            ? `Nothing matches “${p.query}”.`
            : 'Nothing here yet. Save a word from Notes in the editor.'}
        </p>
      )}
      <p className={styles.muted}>Words arrive here from Notes in the editor.</p>
      <div>
        <Button variant="secondary" icon={<Icon name="plus" />} onClick={() => p.onSelect(NEW)}>
          {p.addLabel}
        </Button>
      </div>
      {p.selected === NEW && p.panel}
    </section>
  );
}

/**
 * A verb's form as the course names it ("(ن)", "(IV)"), with its model verb (in the table, only
 * in its title: §8d); "—" when unset.
 */
function FormCell({ verb, short }: { verb: VerbEntry; short?: boolean }) {
  const bab = verbForm(verb);
  if (!bab) {
    return (
      <>
        <span aria-hidden="true" className={styles.none}>
          —
        </span>
        <span className="visually-hidden">not set</span>
      </>
    );
  }
  const name = babLabel(bab, 'course');
  const model = babOf(bab)?.ar;
  return (
    <span className={styles.formCell} title={short ? model : undefined}>
      <span lang={hasArabic(name) ? 'ar' : undefined} className={styles.formChip}>
        {name}
      </span>
      {!short && (
        <span lang="ar" dir="rtl" className={styles.formAr}>
          {model}
        </span>
      )}
    </span>
  );
}

/* ---------- Particles grid ---------- */

function ParticleGrid(p: {
  rows: VocabRecord<'particles'>[];
  exiting: Set<string>;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <section aria-label="Particles" className={styles.particles}>
      <div dir="rtl" className={styles.particleGrid}>
        {p.rows.map((r) => (
          <Appear
            as="button"
            cls="m-rise"
            key={r.id}
            {...(p.exiting.has(r.id) ? { 'data-exit': '', 'aria-hidden': true, tabIndex: -1 } : {})}
            type="button"
            data-entry={r.id}
            aria-pressed={r.id === p.selected}
            className={`${styles.particleCard} m-state m-press`}
            onClick={() => p.onSelect(r.id)}
          >
            <span lang="ar" className={styles.particleAr}>
              {r.entry.particle}
            </span>
            <span dir="ltr" className={styles.particleMeaning}>
              {r.entry.meaning}
            </span>
            <span dir="ltr" className={styles.seenMeta}>
              Seen in {r.seenIn.length} {r.seenIn.length === 1 ? 'sentence' : 'sentences'}
            </span>
          </Appear>
        ))}
        <button type="button" className={styles.addCard} onClick={() => p.onSelect(NEW)}>
          <Icon name="plus" />
          <span dir="ltr">Add particle</span>
          <span dir="ltr" className={styles.addCardHint}>
            A word or a single letter, like{' '}
            <span lang="ar" className={styles.inlineAr}>
              بِ
            </span>
          </span>
        </button>
      </div>
      <p className={styles.note}>Particles arrive here from Notes in the editor.</p>
    </section>
  );
}

/* ---------- Detail panel ---------- */

function DetailPanel({
  bank,
  record,
  onClose,
  onGone,
  onSaved,
  onRemove,
}: {
  bank: BankSlug;
  record: VocabRecord<BankSlug> | null;
  onClose: () => void;
  /** Where focus goes when it closes: the page puts it on the entry's row, or the search. */
  onGone: () => void;
  onSaved: (id: string) => void;
  onRemove: (id: string, title: string) => void;
}) {
  // Esc leaves a field, then closes the entry; × too. Focus goes back to what opened it: the
  // entry's row (it may have opened by itself, as the first entry does), or Add for a new one; a
  // new entry starts in its first field.
  const opener = useOpener();
  const root = useRef<HTMLElement>(null);
  const close = () => {
    onClose();
    if (record) onGone();
    else giveBack(opener, onGone);
  };
  useEffect(() => {
    if (!record) root.current?.querySelector<HTMLElement>('input, select, textarea')?.focus();
  }, [record]);
  // At phone width the entry opens under its card: bring it into view.
  const compact = useCompact();
  useEffect(() => {
    if (compact) root.current?.scrollIntoView({ block: 'nearest' });
  }, [compact]);
  const meta = BANKS.find((b) => b.id === bank) as (typeof BANKS)[number];
  const qc = useQueryClient();
  const [draft, setDraft] = useState<EntryTypes[BankSlug]>(record?.entry ?? blank(bank));
  // Verbs open read-only with Edit (Verbs frame); isms and particles open as forms.
  const [editing, setEditing] = useState(bank !== 'verbs' || record === null);

  const save = useMutation({
    mutationFn: () => {
      const entry = cleanEntry(draft) as never;
      return record ? api.updateVocab(bank, record.id, entry) : api.createVocab(bank, entry);
    },
    onSuccess: ({ id }) => {
      void qc.invalidateQueries({ queryKey: ['vocab'] });
      if (bank === 'verbs') setEditing(false);
      onSaved(id);
    },
  });

  const title = headword(bank, record?.entry ?? draft) || `New ${meta.kind.toLowerCase()}`;
  let body: ReactNode;
  if (bank === 'isms') {
    body = (
      <IsmForm
        layout="panel"
        value={draft as IsmEntry}
        onChange={setDraft}
        showSingular={record === null}
      />
    );
  } else if (bank === 'particles') {
    body = <ParticleForm layout="panel" value={draft as ParticleEntry} onChange={setDraft} />;
  } else if (editing) {
    body = <VerbForm layout="panel" value={draft as VerbEntry} onChange={setDraft} />;
  } else {
    body = <VerbSummary verb={draft as VerbEntry} />;
  }

  return (
    <section
      ref={root}
      aria-label={`Entry: ${title}`}
      className={styles.panel}
      tabIndex={-1}
      onKeyDown={(e) => panelEscape(e, root.current, close)}
    >
      <div className={styles.panelHead}>
        <div className={styles.panelTitleBlock}>
          <span className={styles.kind}>
            {meta.kind}{' '}
            <span lang="ar" className={styles.kindAr}>
              {meta.kindAr}
            </span>
          </span>
          <h2 lang="ar" className={styles.entryTitle}>
            {title}
          </h2>
        </div>
        <Button
          variant="ghost"
          iconOnly
          aria-label="Close entry"
          icon={<Icon name="close" />}
          onClick={close}
        />
      </div>

      {body}

      {record && <SeenInList seenIn={record.seenIn} />}

      <div className={styles.panelFoot}>
        {record ? (
          <Button variant="text" onClick={() => onRemove(record.id, title)}>
            Remove from bank
          </Button>
        ) : (
          <span />
        )}
        {save.error && (
          <span role="alert" className={styles.error}>
            {save.error.message}
          </span>
        )}
        {editing ? (
          <Button variant="primary" disabled={save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
        ) : (
          <Button variant="primary" onClick={() => setEditing(true)}>
            Edit
          </Button>
        )}
      </div>
    </section>
  );
}

function VerbSummary({ verb }: { verb: VerbEntry }) {
  const tile = (ar: string, value: string, en: string) => (
    <div className={styles.formTile}>
      <span lang="ar" className={styles.formTileAr}>
        {ar}
      </span>
      <span lang="ar" className={styles.formTileValue}>
        {value || '—'}
      </span>
      <span dir="ltr" className={styles.formTileEn}>
        {en}
      </span>
    </div>
  );
  const bab = verbForm(verb);
  const b = bab ? babOf(bab) : undefined;
  const facts = factsOf(verb);
  return (
    <>
      <div dir="rtl" className={styles.forms}>
        {tile('الماضي', verb.past, 'Past')}
        {tile('المضارع', verb.present, 'Present / future')}
        {tile('المصدر', verb.masdars.join('، '), 'Source noun')}
      </div>
      <div className={styles.readField}>
        <span className={styles.subLabel}>
          Verb form{' '}
          <span lang="ar" className={styles.kindAr}>
            {factNameAr('attr/verb_form')}
          </span>
        </span>
        {b && bab ? (
          <div className={styles.formBox}>
            <span className={styles.formKind}>
              {b.letter ? 'Simple' : 'Enhanced'}{' '}
              <span lang={b.letter ? 'ar' : undefined} className={styles.formKindAr}>
                {babLabel(bab, 'course')}
              </span>
            </span>
            <span className={styles.formPattern}>
              <span lang="ar" className={styles.formPatternMain}>
                {b.ar}
              </span>
            </span>
          </div>
        ) : (
          <span className={styles.readValue}>Not set</span>
        )}
      </div>
      <div className={styles.pair}>
        <div className={styles.readField}>
          <span className={styles.subLabel}>English</span>
          <span className={styles.readValue}>{verb.english || '—'}</span>
        </div>
        <div className={styles.readField}>
          <span className={styles.subLabel}>
            Root{' '}
            <span lang="ar" className={styles.kindAr}>
              الجذر
            </span>
          </span>
          <span dir="rtl" lang="ar" className={styles.rootLetters}>
            {verb.root.map((l, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: root letters are positional.
              <span key={i} className={styles.rootLetter}>
                {l}
              </span>
            ))}
          </span>
        </div>
      </div>
      {facts.length > 0 && (
        <div className={styles.pair}>
          {facts.map((f) => (
            <div key={f.attr} className={styles.readField}>
              <span className={styles.subLabel}>
                {capital(f.name)}{' '}
                <span lang="ar" className={styles.kindAr}>
                  {f.nameAr}
                </span>
              </span>
              <span className={`${styles.readValue} ${styles.factValue}`}>
                <FactValue fact={f} />
              </span>
            </div>
          ))}
        </div>
      )}
      {bab && <BabTables bab={bab} />}
    </>
  );
}

/** The table's "Seen in" cell: the first place, named as the editor names it. */
function SeenLink({ seen, more }: { seen: SeenIn; more: number }) {
  const place = usePlaceOf()(seen.bookSlug, seen.position);
  return (
    <Link
      to={`/books/${seen.bookSlug}/${seen.position}`}
      title={`${place.label} · ${place.title}`}
      className={styles.seenLink}
      onClick={(ev) => ev.stopPropagation()}
    >
      {place.title}
      {more > 0 && ` +${more}`}
    </Link>
  );
}

function SeenInList({ seenIn }: { seenIn: SeenIn[] }) {
  const placeOf = usePlaceOf();
  if (seenIn.length === 0) return null;
  return (
    <div className={styles.readField}>
      <span className={styles.subLabel}>Seen in</span>
      <div className={styles.seenList}>
        {seenIn.map((s) => (
          <Link
            key={`${s.sentenceId}-${s.nodeId}`}
            to={`/books/${s.bookSlug}/${s.position}`}
            className={styles.seen}
          >
            <span className={styles.seenMeta}>
              {placeOf(s.bookSlug, s.position).label} · {placeOf(s.bookSlug, s.position).title}
            </span>
            <span lang="ar" dir="rtl" className={styles.seenText}>
              {s.text.split(' ').map((w, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: words are positional.
                <span key={i}>
                  {i > 0 && ' '}
                  {i === s.wordIndex ? <b>{w}</b> : w}
                </span>
              ))}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
