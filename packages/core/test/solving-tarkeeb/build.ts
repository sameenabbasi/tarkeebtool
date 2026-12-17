/**
 * Builds a sentence's analysis the way a learner does it in the editor, from a written-out tarkīb:
 * cut the words, classify every part, add the hidden and elided words, group bottom-up, give
 * every edge its role, draw the links. Only the editor's own builders and the spec's ops are used,
 * and every op is applied with the integrity check (I1–I8), so a sentence that builds is one a
 * learner can build.
 */
import { newDoc } from '../../src/model/create.ts';
import type { AnalysisDoc, Id, ImplicitKind, TermId } from '../../src/model/doc.ts';
import { makeView } from '../../src/model/view.ts';
import {
  addImplicitOps,
  groupOp,
  partsInOrder,
  setRoleOp,
  splitWordOps,
} from '../../src/ops/edit.ts';
import { applyOp, type Op } from '../../src/ops/ops.ts';

/** A written part (a word, or a piece of one cut with `|` in the text). */
export interface WordSpec {
  t: 'w';
  /** The part as written. A repeated part is matched in order of appearance in the tree. */
  text: string;
  cls: TermId;
  role?: TermId;
  /** The form to name it by when the written form fuses letters (لِلنَّاسِ → لِ + النَّاسِ). */
  restored?: string;
  attrs?: Record<string, string>;
  /** Qualifiers on the part's edge (مؤخر، مخصوص بالمدح …). */
  quals?: TermId[];
}

/** A hidden or elided word, placed beside a written part. */
export interface ImplicitSpec {
  t: 'i';
  /** Its text as the book gives it, or null when the book does not name it. */
  text: string | null;
  kind: ImplicitKind;
  cls: TermId;
  role?: TermId;
  /** The part it is anchored to (`text` or `text#n` for the n-th one; implicit texts count). */
  at: string;
  side: 'before' | 'after';
  /** A name for links to it, when it has no text. */
  ref?: string;
}

export interface GroupSpec {
  t: 'g';
  cx: TermId;
  role?: TermId;
  kids: Spec[];
  facets?: Record<string, string>;
  /** Qualifiers on the group's own edge (مقدم، مؤخر …). */
  quals?: TermId[];
}

export type Spec = WordSpec | ImplicitSpec | GroupSpec;

/** [type, from, to]: endpoints are part texts (`text` or `text#n`), implicit texts included. */
export type RelSpec = [TermId, string, string];

// Short forms for writing the tarkīb out.
const role = (r?: string) => (r ? (r.startsWith('role/') ? r : `role/${r}`) : undefined);
const cls = (c: string) => (c.startsWith('class/') ? c : `class/${c}`);

/** A written part: `w('النَّاسُ', 'ism', 'mubtada')`. */
export const w = (
  text: string,
  c: string,
  r?: string,
  extra: Pick<WordSpec, 'restored' | 'attrs' | 'quals'> = {},
): WordSpec => ({ t: 'w', text, cls: cls(c), role: role(r), ...extra });

type Placement = { side?: 'before' | 'after'; ref?: string };

/**
 * A hidden pronoun (ضمير مستتر) after its verb: `hidden('هُوَ', 'fail', 'يَرْضَى')`. Beside an
 * elided verb, anchor it to that verb with `side: 'before'` so it reads after it.
 */
export const hidden = (
  text: string | null,
  r: string,
  at: string,
  p: Placement = {},
): ImplicitSpec => ({
  t: 'i',
  text,
  kind: 'mustatir',
  cls: 'class/damir_mustatir',
  role: role(r),
  at,
  side: p.side ?? 'after',
  ...(p.ref ? { ref: p.ref } : {}),
});

/** A visible subject suffix the book names as a pronoun "inside" its verb (جَهِلُوْا: هُمْ). */
export const inside = (
  text: string | null,
  r: string,
  at: string,
  p: Placement = {},
): ImplicitSpec => ({
  t: 'i',
  text,
  kind: 'contained',
  cls: 'class/damir_muttasil',
  role: role(r),
  at,
  side: p.side ?? 'after',
  ...(p.ref ? { ref: p.ref } : {}),
});

/** An elided word (محذوف), before the written part it stands beside. */
export const omitted = (text: string | null, c: string, r: string, at: string): ImplicitSpec => ({
  t: 'i',
  text,
  kind: 'mahdhuf',
  cls: cls(c),
  role: role(r),
  at,
  side: 'before',
});

/** A group: `g('murakkab_idafi', 'mubtada', …kids)`. */
export const g = (cx: string, r: string | undefined, ...kids: Spec[]): GroupSpec => ({
  t: 'g',
  cx: cx.startsWith('cx/') ? cx : `cx/${cx}`,
  role: role(r),
  kids,
});

/** A group with facets recorded on it (a command is a جملة فعلية إنشائية). */
export const gf = (
  cx: string,
  r: string | undefined,
  facets: Record<string, string>,
  ...kids: Spec[]
): GroupSpec => ({ ...g(cx, r, ...kids), facets });

export interface Built {
  doc: AnalysisDoc;
  /** Ops applied, in order (each passed the integrity check). */
  ops: number;
}

/**
 * Builds `tree` over `text` (`|` cuts a written word into parts). The tree's root is the sentence:
 * it is typed in place (the editor's sentence group), not grouped anew.
 */
export function build(text: string, tree: GroupSpec, relations: RelSpec[] = []): Built {
  let i = 0;
  const newId = () => `x${i++}`;
  let doc = newDoc(text.replaceAll('|', ''), newId);
  let ops = 0;
  const view = () => makeView(doc);
  const run = (op: Op | null, what: string) => {
    if (!op) throw new Error(`nothing to do: ${what}`);
    doc = applyOp(doc, op).doc; // throws when I1–I8 fail
    ops++;
  };

  // 1. Cut the words.
  text
    .split(/\s+/)
    .filter(Boolean)
    .forEach((word, wordIndex) => {
      if (word.includes('|')) run(splitWordOps(view(), wordIndex, word.split('|'), newId), word);
    });

  // 2. Find each written part of the tree among the parts, in order.
  const used = new Set<Id>();
  const ids = new Map<Spec, Id>();
  const named: { text: string; id: Id }[] = [];
  const walk = (s: Spec, f: (s: Spec) => void) => {
    f(s);
    if (s.t === 'g') for (const k of s.kids) walk(k, f);
  };
  walk(tree, (s) => {
    if (s.t !== 'w') return;
    const part = partsInOrder(view()).find((p) => p.text === s.text && !used.has(p.id));
    if (!part) throw new Error(`no part «${s.text}» left in «${text}»`);
    used.add(part.id);
    ids.set(s, part.id);
    named.push({ text: s.text, id: part.id });
  });
  const unplaced = partsInOrder(view()).filter((p) => !used.has(p.id));
  if (unplaced.length) throw new Error(`not in the tree: ${unplaced.map((p) => p.text).join(' ')}`);

  /** A part by its text, `text#n` for the n-th one. */
  const find = (ref: string): Id => {
    const [t, n] = ref.split('#');
    const hit = named.filter((x) => x.text === t)[Number(n ?? 1) - 1];
    if (!hit) throw new Error(`no part «${ref}»`);
    return hit.id;
  };

  // 3. Classify the written parts; restored forms and attributes.
  walk(tree, (s) => {
    if (s.t !== 'w') return;
    const id = ids.get(s) as Id;
    run({ op: 'class.set', nodeId: id, wordClass: s.cls }, s.text);
    if (s.restored) {
      const leaf = doc.nodes[id];
      if (leaf?.kind !== 'leaf') throw new Error('not a leaf');
      run({ op: 'segment.setRestored', segmentId: leaf.segmentId, restored: s.restored }, s.text);
    }
    for (const [attr, value] of Object.entries(s.attrs ?? {}))
      run({ op: 'attr.set', target: { node: id }, attr, value }, `${s.text} ${attr}`);
  });

  // 4. Add the hidden and elided words beside their anchors.
  walk(tree, (s) => {
    if (s.t !== 'i') return;
    const before = new Set(Object.keys(doc.nodes));
    const spec = {
      implicitKind: s.kind,
      wordClass: s.cls,
      side: s.side,
      ...(s.text ? { text: s.text } : {}),
    };
    run(addImplicitOps(view(), find(s.at), spec, newId), `implicit ${s.text}`);
    const id = Object.keys(doc.nodes).find(
      (k) => !before.has(k) && doc.nodes[k]?.kind === 'implicit',
    );
    if (!id) throw new Error('implicit not created');
    ids.set(s, id);
    const name = s.ref ?? s.text;
    if (name) named.push({ text: name, id });
  });

  // 5. Group bottom-up; the root is the sentence group itself.
  const sentence = view().parentOf.get(ids.get(firstPart(tree)) as Id)?.parent.id as Id;
  const group = (s: GroupSpec, root: boolean): Id => {
    const kids = s.kids.map((k) => (k.t === 'g' ? group(k, false) : (ids.get(k) as Id)));
    if (root) {
      run({ op: 'construction.set', nodeId: sentence, construction: s.cx }, s.cx);
      ids.set(s, sentence);
      return sentence;
    }
    run(groupOp(view(), kids, s.cx, newId), s.cx);
    const id = view().parentOf.get(kids[0] as Id)?.parent.id as Id;
    ids.set(s, id);
    return id;
  };
  group(tree, true);
  // A group's children are kept in reading order by the editor; the tree must agree.
  const check = (s: Spec) => {
    if (s.t !== 'g') return;
    const node = doc.nodes[ids.get(s) as Id];
    if (node?.kind !== 'composition') throw new Error('not a group');
    const want = s.kids.map((k) => ids.get(k));
    const have = node.children.map((e) => e.childId);
    if (want.join() !== have.join())
      throw new Error(`${s.cx}: children out of order (write them in reading order)`);
    s.kids.forEach(check);
  };
  check(tree);

  // 6. Roles, facets.
  walk(tree, (s) => {
    const id = ids.get(s) as Id;
    if (s.role) run(setRoleOp(view(), id, s.role), `${s.t === 'g' ? s.cx : s.text} ${s.role}`);
    if (s.t !== 'i' && s.quals?.length) {
      const edgeId = view().parentOf.get(id)?.child.edge.id as Id;
      run({ op: 'qualifiers.set', edgeId, qualifiers: s.quals }, 'qualifiers');
    }
    if (s.t === 'g')
      for (const [facet, value] of Object.entries(s.facets ?? {}))
        run({ op: 'facet.set', nodeId: id, facet, value }, facet);
  });
  run(setRoleOp(view(), sentence, 'role/jumla_ibtidaiyya'), 'sentence role');

  // 7. Links.
  relations.forEach(([type, from, to], n) => {
    run(
      {
        op: 'relation.add',
        relation: {
          id: `rel${n}`,
          type,
          from: { node: find(from) },
          to: { node: find(to) },
          ...(type === 'rel/raabit' ? { attrs: { kind: 'damir' } } : {}),
        },
      },
      `${type} ${from} → ${to}`,
    );
  });

  return { doc, ops };
}

function firstPart(s: Spec): Spec {
  if (s.t !== 'g') return s;
  for (const k of s.kids) {
    const p = firstPart(k);
    if (p.t === 'w') return p;
  }
  return s;
}
