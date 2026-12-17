import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type CaseSpec, registry, type UserTerm } from '@tarkeeb/core';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { api } from '../app/api.ts';
import { backTarget } from '../app/lastSentence.ts';
import shell from '../app/Shell.module.css';
import { ariaKeys } from '../editor/keymap.ts';
import { Button, buttonClass } from '../ui/Button.tsx';
import { useTouch } from '../ui/breakpoints.ts';
import { panelEscape } from '../ui/focus.ts';
import { Icon } from '../ui/Icon.tsx';
import { readAs } from '../ui/readAs.ts';
import { rovingKey, searchFieldKey, useSlashToSearch } from '../ui/roving.ts';
import forms from '../vocab/forms.module.css';
import page from '../vocab/VocabPage.module.css';
import { matchingTerms } from './filter.ts';
import styles from './TermsPage.module.css';

type Kind = UserTerm['kind'];
const KINDS: { id: Kind; label: string; ar: string }[] = [
  { id: 'role', label: 'Role', ar: 'دور' },
  { id: 'cx', label: 'Construction', ar: 'تركيب' },
  { id: 'class', label: 'Class', ar: 'نوع' },
];
const CASES: { id: CaseSpec; ar: string; en: string }[] = [
  { id: 'rafa', ar: 'رفع', en: 'raf' },
  { id: 'nasb', ar: 'نصب', en: 'nasb' },
  { id: 'jarr', ar: 'جر', en: 'jarr' },
  { id: 'jazm', ar: 'جزم', en: 'jazm' },
  { id: 'none', ar: 'لا محل', en: 'none' },
  { id: 'follows', ar: 'تابع', en: 'follows what it follows' },
  { id: 'by_construction', ar: 'بحسب التركيب', en: 'by construction' },
];
const ROOT_CLASSES = ['class/ism', 'class/fiil', 'class/harf'];

/** English (or anything) → a slug for the id: lower-case Latin, digits, underscores. */
const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

const blank = (kind: Kind, ar = ''): Draft => ({
  kind,
  ar,
  en: '',
  slug: '',
  family: registry.families[0]?.id ?? '',
  case: 'none',
  parents: [],
  parent: 'class/ism',
});
interface Draft {
  kind: Kind;
  ar: string;
  en: string;
  slug: string;
  family: string;
  case: CaseSpec;
  parents: string[];
  parent: string;
}

/**
 * My terms (spec §12 user overlays): roles, constructions and word classes the learner adds when
 * the registry has no name for what they see. They join the menus beside the built-in ones and are
 * marked "custom" by an advisory wherever they are used.
 *
 * Keys (keymap section "Contents, vocab and terms"): the search has focus on open (the English
 * field when a menu sent a new term's Arabic name); `/` comes back to it; in it Esc clears, then
 * leaves it for the list, and ↓ goes to the first term; ↑ ↓ (j k) move along the terms. Edit puts
 * focus in the form; Esc leaves a field, then cancels the edit and focus goes back to its Edit.
 */
export function TermsPage() {
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const back = backTarget(useLocation().state);
  const terms = useQuery({ queryKey: ['terms'], queryFn: api.terms });
  const startKind = (params.get('kind') as Kind | null) ?? 'role';
  const [draft, setDraft] = useState<Draft>(() =>
    blank(KINDS.some((k) => k.id === startKind) ? startKind : 'role', params.get('ar') ?? ''),
  );
  const [editing, setEditing] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const englishRef = useRef<HTMLInputElement>(null);
  const arabicRef = useRef<HTMLInputElement>(null);
  // Search first; but a new term sent from a menu (its Arabic name filled in) wants its English. On
  // touch the search waits for a tap (the phone's keyboard would cover the page).
  const touch = useTouch();
  useEffect(() => {
    if (params.get('ar')) englishRef.current?.focus({ preventScroll: true });
    else if (!touch) searchRef.current?.focus({ preventScroll: true });
  }, [params, touch]);
  useSlashToSearch(searchRef);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const slug = draft.slug || slugify(draft.en);
  const id = `user/${draft.kind}/${slug}`;

  const save = useMutation({
    mutationFn: () =>
      api.saveTerm({
        id,
        kind: draft.kind,
        ar: draft.ar.trim(),
        en: draft.en.trim() || null,
        ...(draft.kind === 'role'
          ? { family: draft.family, case: draft.case, parents: draft.parents }
          : {}),
        ...(draft.kind === 'class' ? { parent: draft.parent } : {}),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['terms'] });
      setDraft(blank(draft.kind));
      if (editing) editButton(editing)?.focus();
      setEditing(null);
    },
  });
  const remove = useMutation({
    mutationFn: (t: UserTerm) => api.deleteTerm(t.id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['terms'] }),
  });

  const editButton = (termId: string) =>
    listRef.current?.querySelector<HTMLElement>(`[data-entry="${CSS.escape(termId)}"]`);
  const cancelEdit = () => {
    const was = editing;
    setEditing(null);
    setDraft(blank(draft.kind));
    if (was) editButton(was)?.focus();
  };
  const edit = (t: UserTerm) => {
    setEditing(t.id);
    // The form is beside the list: focus goes to its first field.
    requestAnimationFrame(() => arabicRef.current?.focus());
    setDraft({
      kind: t.kind,
      ar: t.ar,
      en: t.en ?? '',
      slug: t.id.split('/')[2] ?? '',
      family: t.family ?? registry.families[0]?.id ?? '',
      case: t.case ?? 'none',
      parents: t.parents ?? [],
      parent: t.parent ?? 'class/ism',
    });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (draft.ar.trim() && slug) save.mutate();
  };

  // The one search (core): Arabic, English or id, ranked; the list keeps its kinds.
  const all = terms.data ?? [];
  const shownTerms = matchingTerms(all, query);
  const entries = () => [...(listRef.current?.querySelectorAll<HTMLElement>('[data-entry]') ?? [])];
  const toList = () => {
    const first = entries()[0];
    first?.focus();
    return !!first;
  };

  // The registry already carries the learner's own constructions once they are loaded: one each.
  const constructions = [
    ...new Map(
      [
        ...registry.constructions.filter((c) => c.kind !== 'text'),
        ...(terms.data ?? []).filter((t) => t.kind === 'cx'),
      ].map((c) => [c.id, c]),
    ).values(),
  ];

  return (
    <>
      <header className={page.bar}>
        <Link to={back.href} className={buttonClass('toolbar', false, page.back)}>
          <Icon name="back" />
          {back.label}
        </Link>
        <div className={page.titleBlock}>
          <span className={page.bookTitle}>{back.bookTitle}</span>
          <h1 className={page.pageTitle}>My terms</h1>
        </div>
        <div className={page.tools}>
          <label className={page.search}>
            <Icon name="search" />
            <span className="visually-hidden">Search your terms</span>
            <input
              ref={searchRef}
              type="search"
              autoCapitalize="none"
              autoCorrect="off"
              placeholder="Arabic, English or id"
              aria-keyshortcuts={ariaKeys('search')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => searchFieldKey(e, query, () => setQuery(''), toList)}
            />
          </label>
        </div>
      </header>
      <main className={`${shell.workspace} m-fade`}>
        <div className={page.page}>
          <div className={page.layout}>
            <section
              ref={listRef}
              aria-label="Custom terms"
              className={`${page.listCard} ${styles.list}`}
              onKeyDown={(e) => {
                if (!(e.target as HTMLElement).hasAttribute('data-entry')) return;
                if (rovingKey(e, entries(), { vertical: true })) return;
                // Up from the first term: back to the search.
                if ((e.key === 'ArrowUp' || e.code === 'KeyK') && !e.ctrlKey && !e.metaKey) {
                  e.preventDefault();
                  searchRef.current?.focus();
                }
              }}
            >
              {terms.error ? (
                <p className={shell.message}>Could not load your terms: {terms.error.message}</p>
              ) : all.length > 0 && shownTerms.length === 0 ? (
                <p className={styles.empty}>
                  Nothing matches “{query}”.{readAs(query)}
                </p>
              ) : all.length === 0 ? (
                <p className={styles.empty}>
                  No custom terms yet. Add one when the registry has no name for what you see; it
                  joins the menus and is marked as custom wherever you use it.
                </p>
              ) : (
                KINDS.map((k) => {
                  const rows = shownTerms.filter((t) => t.kind === k.id);
                  if (!rows.length) return null;
                  return (
                    <div key={k.id} className={styles.group}>
                      <h2 className={page.kind}>
                        {k.label} <span className={page.kindAr}>{k.ar}</span>
                      </h2>
                      <ul className={styles.rows}>
                        {rows.map((t) => (
                          <li key={t.id} className={styles.row}>
                            <span lang="ar" className={styles.ar}>
                              {t.ar}
                            </span>
                            <span className={styles.en}>{t.en}</span>
                            <code className={styles.id}>{t.id}</code>
                            <Button
                              variant="text"
                              data-entry={t.id}
                              aria-label={`Edit ${t.ar}`}
                              onClick={() => edit(t)}
                            >
                              Edit
                            </Button>
                            <Button
                              variant="text"
                              aria-label={`Delete ${t.ar}`}
                              onClick={() => remove.mutate(t)}
                            >
                              Delete
                            </Button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })
              )}
            </section>

            <form
              ref={formRef}
              className={page.panel}
              onSubmit={submit}
              aria-label="Term"
              tabIndex={-1}
              onKeyDown={(e) =>
                panelEscape(e, formRef.current, () => {
                  if (editing) cancelEdit();
                  else searchRef.current?.focus();
                })
              }
            >
              <div className={page.panelHead}>
                <div className={page.panelTitleBlock}>
                  <span className={page.kind}>{editing ? 'Edit term' : 'New term'}</span>
                </div>
              </div>
              <fieldset className={`${forms.segmented} ${styles.kinds}`}>
                <legend className="visually-hidden">Kind</legend>
                {KINDS.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    className={`${forms.segment} m-state`}
                    aria-pressed={draft.kind === k.id}
                    disabled={!!editing}
                    onClick={() => set({ kind: k.id })}
                  >
                    {k.label} <span className={forms.segmentAr}>{k.ar}</span>
                  </button>
                ))}
              </fieldset>
              <label className={forms.field}>
                <span className={forms.label}>Arabic name</span>
                <input
                  ref={arabicRef}
                  className={forms.input}
                  lang="ar"
                  dir="rtl"
                  required
                  value={draft.ar}
                  onChange={(e) => set({ ar: e.target.value })}
                />
              </label>
              <label className={forms.field}>
                <span className={forms.label}>English</span>
                <input
                  ref={englishRef}
                  className={forms.input}
                  value={draft.en}
                  placeholder="e.g. sworn-by noun"
                  onChange={(e) => set({ en: e.target.value })}
                />
              </label>
              <label className={forms.field}>
                <span className={forms.label}>Id</span>
                <span className={forms.help}>
                  <code>user/{draft.kind}/</code>
                </span>
                <input
                  className={forms.input}
                  value={draft.slug || slugify(draft.en)}
                  disabled={!!editing}
                  pattern="[a-z0-9_]+"
                  placeholder="from the English"
                  onChange={(e) => set({ slug: slugify(e.target.value) })}
                />
              </label>

              {draft.kind === 'role' && (
                <>
                  <label className={forms.field}>
                    <span className={forms.label}>Family</span>
                    <select
                      className={forms.input}
                      value={draft.family}
                      onChange={(e) => set({ family: e.target.value })}
                    >
                      {registry.families.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.ar}
                          {f.en ? ` · ${f.en}` : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className={forms.field}>
                    <span className={forms.label}>Case (position)</span>
                    <select
                      className={forms.input}
                      value={draft.case}
                      onChange={(e) => set({ case: e.target.value as CaseSpec })}
                    >
                      {CASES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.ar} · {c.en}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className={forms.field}>
                    <span className={forms.label}>A part of (optional)</span>
                    <span className={forms.help}>
                      Constructions that offer it under "fits here"; it is always found by search.
                    </span>
                    <select
                      className={forms.input}
                      value=""
                      onChange={(e) =>
                        e.target.value &&
                        set({ parents: [...new Set([...draft.parents, e.target.value])] })
                      }
                    >
                      <option value="">Add a construction…</option>
                      {constructions.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.ar}
                        </option>
                      ))}
                    </select>
                  </label>
                  {draft.parents.length > 0 && (
                    <ul className={styles.chips} aria-label="A part of">
                      {draft.parents.map((p) => (
                        <li key={p}>
                          <button
                            type="button"
                            lang="ar"
                            className={`${styles.chip} m-state m-press`}
                            aria-label={`Remove ${constructions.find((c) => c.id === p)?.ar ?? p}`}
                            onClick={() => set({ parents: draft.parents.filter((x) => x !== p) })}
                          >
                            {constructions.find((c) => c.id === p)?.ar ?? p}
                            <Icon name="close" size={12} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}

              {draft.kind === 'class' && (
                <label className={forms.field}>
                  <span className={forms.label}>Under</span>
                  <select
                    className={forms.input}
                    value={draft.parent}
                    onChange={(e) => set({ parent: e.target.value })}
                  >
                    {registry.classes
                      .filter((c) => !c.id.startsWith('user/'))
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {ROOT_CLASSES.includes(c.id) ? c.ar : `  ${c.ar}`}
                        </option>
                      ))}
                  </select>
                </label>
              )}

              {save.error && <p className={page.error}>{save.error.message}</p>}
              <div className={page.panelFoot}>
                {editing ? (
                  <Button variant="text" onClick={cancelEdit}>
                    Cancel
                  </Button>
                ) : (
                  <span />
                )}
                <Button
                  type="submit"
                  variant="primary"
                  disabled={!draft.ar.trim() || !slug || save.isPending}
                >
                  {editing ? 'Save term' : 'Add term'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      </main>
    </>
  );
}
