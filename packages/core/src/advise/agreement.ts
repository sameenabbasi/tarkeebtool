/**
 * Agreement and transitivity (docs/sarf-research.md §2 "Agreement", §4 "Advisories"): a short,
 * hand-written set of checks over two words of one construction, warning only where the books
 * say واجب; what they allow (جائز) is never noted. Each compares facts recorded on both words and
 * is silent when one is missing (spec §14: unknown is not wrong; the tool never infers a feature
 * to complete a check). Sources: نعت, Ibn ʿAqīl 3:192–194 and Jāmiʿ 3:224–226; خبر, Jāmiʿ 2:259;
 * the verb before its فاعل, Jāmiʿ 2:239; objects against transitivity, SPEC §7.
 */

import { headChild, positionOf, terminals } from '../model/derive.ts';
import type { CompositionNode, Node } from '../model/doc.ts';
import type { View, ViewChild } from '../model/view.ts';
import {
  attributeOf,
  classAncestry,
  classOf,
  constructionOf,
  findValue,
  registry,
  rootClass,
  termLabel,
  valuePath,
} from '../registry/index.ts';
import { isBuilt } from '../sarf/declension.ts';
import { type Advisory, valueLabel, withOverride } from './advisory.ts';
import { attrValue, fillerCategories } from './compat.ts';

const fact = (view: View, n: Node, attr: string) => {
  const v = attrValue(view, n, attr);
  return typeof v === 'string' ? v : undefined;
};

/** The word at the head of a filler (following construction heads); undefined for a headless group. */
function headWord(view: View, n: Node): Node | undefined {
  if (n.kind === 'leaf' || n.kind === 'implicit') return n;
  if (n.kind !== 'composition') return undefined;
  const h = headChild(view, n);
  return h ? headWord(view, h.node) : undefined;
}

const wordClass = (n: Node | undefined) =>
  n && (n.kind === 'leaf' || n.kind === 'implicit') ? n.wordClass : undefined;

/** A single noun or noun phrase (مفرد): not a clause, a شبه جملة, a quotation or a مصدر مؤول. */
function isMufrad(view: View, n: Node): boolean {
  const cats = fillerCategories(view, n);
  return (
    cats.has('cat/ism') &&
    !cats.has('cat/shibh_jumla') &&
    !cats.has('cat/mahki') &&
    !cats.has('cat/jumla')
  );
}

/** The number word of the recorded number (mufrad, muthanna, plural: attr/number `sigha`). */
const numberWord = (value: string | undefined) =>
  value ? findValue(attributeOf('attr/number')?.values, value)?.sigha : undefined;

/** معرفة or نكرة, from the recorded definiteness (a kind of معرفة counts as معرفة). */
const definiteness = (value: string | undefined) =>
  value ? valuePath(attributeOf('attr/definiteness')?.values, value)[0]?.id : undefined;

/** The case a word carries: its recorded state; for a built word, its position (محل). */
function caseOf(view: View, n: Node): string | undefined {
  const state = fact(view, n, 'attr/inflection_state');
  if (state) return state;
  const w = headWord(view, n);
  if (!w || !isBuilt(w)) return undefined;
  const p = positionOf(view, n.id);
  return p && p !== 'none' ? p : undefined;
}

/** جامد / مصدر / مشتق: recorded on the word, else its class's (word_classes.yaml `derivation`). */
function derivationOf(view: View, n: Node): string | undefined {
  const own = fact(view, n, 'attr/derivation');
  if (own) return own;
  for (const c of classAncestry(wordClass(headWord(view, n)))) {
    const d = classOf(c)?.derivation;
    if (d) return d;
  }
  return undefined;
}

/**
 * Words whose number and gender do not follow what they describe, by their own form: a مصدر used
 * as a description stays singular masculine (Jāmiʿ 3:225), and an اسم تفضيل agrees only with أل
 * (Jāmiʿ 1:196–198), so it is checked only when recorded معرف بأل.
 */
function keepsOwnForm(view: View, n: Node): boolean {
  if (derivationOf(view, n) === 'masdar') return true;
  const cls = wordClass(headWord(view, n));
  if (classAncestry(cls).includes('class/ism_tafdil'))
    return fact(view, n, 'attr/definiteness') !== 'bi_al';
  return false;
}

/** اسم الجمع and اسم الجنس الجمعي take either number (Jāmiʿ 3:226). */
const COLLECTIVE = new Set(['ism_jam', 'ism_jins_jami']);
/** A rational plural may take a feminine singular description unless it is a sound masculine one. */
const SOUND_MASCULINE = new Set(['jam_mudhakkar_salim', 'mulhaq_bi_jam_mudhakkar']);

interface Mismatch {
  feature: 'case' | 'definiteness' | 'number' | 'gender';
  /** What the owner and this word carry, as the registry names them. */
  owner: string;
  dep: string;
  /** A rule of its own to state instead of plain agreement. */
  message?: string;
}

/** The feature's name: the attribute's label, or the الإعراب section's for case. */
const featureLabel = (f: Mismatch['feature']) =>
  f === 'case'
    ? (registry.attributeGroups.find((g) => g.id === 'irab')?.ar ?? '')
    : termLabel(`attr/${f}`);

/**
 * Number and gender of `dep` (a نعت, a خبر) against `owner` (its منعوت, its مبتدأ). Both numbers
 * must be recorded. A plural owner needs `attr/aql`: a non-human plural takes a plural or a
 * feminine singular (Jāmiʿ 3:225–226); `rationalFeminine` also lets a rational plural that is not
 * a sound masculine one take a feminine singular (Jāmiʿ 3:226, said of the نعت).
 */
function numberAndGender(
  view: View,
  owner: Node,
  dep: Node,
  ownerRole: string,
  rationalFeminine: boolean,
): Mismatch[] {
  if (keepsOwnForm(view, dep)) return [];
  const nO = fact(view, owner, 'attr/number');
  const nD = fact(view, dep, 'attr/number');
  const sO = numberWord(nO);
  const sD = numberWord(nD);
  if (!nO || !nD || !sO || !sD || COLLECTIVE.has(nO)) return [];
  const gO = fact(view, owner, 'attr/gender');
  const gD = fact(view, dep, 'attr/gender');
  if (sO === 'plural') {
    const aql = fact(view, owner, 'attr/aql');
    if (!aql) return [];
    if (aql === 'ghayr_aqil') {
      if (sD === 'plural') return [];
      if (sD === 'mufrad') {
        if (!gD || gD === 'muannath') return [];
        const single = valueLabel('attr/number', 'mufrad');
        return [
          {
            feature: 'gender',
            owner: '',
            dep: '',
            message: `its ${termLabel(ownerRole)} is a plural ${valueLabel('attr/aql', 'ghayr_aqil')}, which takes a plural or a ${single} ${valueLabel('attr/gender', 'muannath')}; this one is ${single} ${valueLabel('attr/gender', gD)}.`,
          },
        ];
      }
      // A dual: the number is wrong; the gender of a non-human plural is not compared.
      return [
        {
          feature: 'number',
          owner: valueLabel('attr/number', nO),
          dep: valueLabel('attr/number', nD),
        },
      ];
    } else if (rationalFeminine && sD === 'mufrad' && !SOUND_MASCULINE.has(nO)) {
      if (!gD || gD === 'muannath') return [];
    }
  }
  const out: Mismatch[] = [];
  if (sO !== sD)
    out.push({
      feature: 'number',
      owner: valueLabel('attr/number', nO),
      dep: valueLabel('attr/number', nD),
    });
  if (gO && gD && gO !== gD)
    out.push({
      feature: 'gender',
      owner: valueLabel('attr/gender', gO),
      dep: valueLabel('attr/gender', gD),
    });
  return out;
}

/**
 * نعت and منعوت: case (the recorded state, or a built word's position), definiteness, and for a
 * نعت حقيقي gender and number. A نعت marked سببي, or one with its own فاعل (the سببي shape),
 * agrees in the first two only (Jāmiʿ 3:224). A نعت recorded as hidden by its neighbour's vowel
 * (جر الجوار) is not compared in case.
 */
function naatMismatches(view: View, manut: ViewChild, naat: ViewChild): Mismatch[] {
  const M = manut.node;
  const N = naat.node;
  if (!isMufrad(view, N) || !isMufrad(view, M)) return [];
  const out: Mismatch[] = [];
  const cM = caseOf(view, M);
  const cN = caseOf(view, N);
  if (cM && cN && cM !== cN && fact(view, N, 'attr/taqdir_reason') !== 'jiwar')
    out.push({
      feature: 'case',
      owner: valueLabel('attr/inflection_state', cM),
      dep: valueLabel('attr/inflection_state', cN),
    });
  const dM = definiteness(fact(view, M, 'attr/definiteness'));
  const dN = definiteness(fact(view, N, 'attr/definiteness'));
  if (dM && dN && dM !== dN)
    out.push({
      feature: 'definiteness',
      owner: valueLabel('attr/definiteness', dM),
      dep: valueLabel('attr/definiteness', dN),
    });
  const sababi =
    naat.qualifiers.includes('qual/naat_sababi') ||
    (!naat.qualifiers.includes('qual/naat_haqiqi') &&
      N.kind === 'composition' &&
      view.children(N).some((k) => k.role === 'role/fail' || k.role === 'role/naib_fail'));
  if (!sababi) out.push(...numberAndGender(view, M, N, 'role/manut', true));
  return out;
}

/** خبر مفرد and its مبتدأ: number and gender, unless the خبر is جامد (it has one form). */
function khabarMismatches(view: View, mubtada: ViewChild, khabar: ViewChild): Mismatch[] {
  const M = mubtada.node;
  const mRole = mubtada.role as string;
  const K = khabar.node;
  if (!isMufrad(view, K) || !isMufrad(view, M)) return [];
  if (derivationOf(view, K) === 'jamid') return [];
  return numberAndGender(view, M, K, mRole, false);
}

/** The first letter a filler covers, for surface order; undefined for an implicit one. */
function firstPos(view: View, n: Node): number | undefined {
  const pos = terminals(view, n).flatMap((t) =>
    t.kind === 'leaf' ? [view.doc.segments[t.segmentId]?.span.start ?? 0] : [],
  );
  return pos.length ? Math.min(...pos) : undefined;
}

/** The مبتدأ and خبر pairs: the nominal sentence's, and those its نواسخ map them to. */
function predicationPairs(cx: string | null | undefined): [string, string][] {
  const c = constructionOf(cx);
  if (!c) return [];
  if (c.id === 'cx/jumla_ismiyya') return [['role/mubtada', 'role/khabar']];
  const map = c.derived_from?.cx === 'cx/jumla_ismiyya' ? c.derived_from.map : undefined;
  return map?.mubtada && map.khabar ? [[`role/${map.mubtada}`, `role/${map.khabar}`]] : [];
}

/** How many مفعول به each transitivity takes (attributes.yaml attr/transitivity). */
const OBJECTS: Record<string, number> = {
  lazim: 0,
  mutaaddi_1: 1,
  mutaaddi_2: 2,
  mutaaddi_3: 3,
  mutaaddi_bi_harf: 0,
};

/** Agreement and object-count advisories on one composition's children. */
export function pairAdvisories(view: View, n: CompositionNode): Advisory[] {
  const kids = view.children(n);
  const out: Advisory[] = [];
  const push = (role: string, ownerRole: string, k: ViewChild, m: Mismatch) =>
    out.push(
      withOverride(
        {
          rule: `${role}#agree:${m.feature}`,
          severity: 'warn',
          target: { edge: k.edge.id },
          message: `${termLabel(role)}: ${
            m.message ??
            `agrees with its ${termLabel(ownerRole)} in ${featureLabel(m.feature)}; the ${termLabel(ownerRole)} is ${m.owner}, this one ${m.dep}.`
          }`,
        },
        k.edge.overrides,
      ),
    );

  const manut = kids.find((k) => k.role === 'role/manut');
  if (manut)
    for (const k of kids)
      if (k.role === 'role/naat')
        for (const m of naatMismatches(view, manut, k)) push('role/naat', 'role/manut', k, m);

  for (const [mRole, kRole] of predicationPairs(n.construction)) {
    const mubtada = kids.find((k) => k.role === mRole);
    if (!mubtada) continue;
    for (const k of kids)
      if (k.role === kRole)
        for (const m of khabarMismatches(view, mubtada, k)) push(kRole, mRole, k, m);
  }

  // A verb before a visible dual or plural subject stays singular (Jāmiʿ 2:239).
  const verb = kids.find((k) => k.role === 'role/fiil');
  const subject = kids.find((k) => k.role === 'role/fail' || k.role === 'role/naib_fail');
  if (verb && subject) {
    const sw = headWord(view, subject.node);
    const sCls = wordClass(sw);
    const visibleNoun =
      sw?.kind === 'leaf' &&
      rootClass(sCls) === 'ism' &&
      !classAncestry(sCls).includes('class/damir');
    const vNum = fact(view, verb.node, 'attr/number');
    const sNum = fact(view, subject.node, 'attr/number');
    const sWord = numberWord(sNum);
    const before = () => {
      const vp = firstPos(view, verb.node);
      const sp = firstPos(view, subject.node);
      return vp !== undefined && sp !== undefined && vp < sp;
    };
    if (
      visibleNoun &&
      vNum &&
      sNum &&
      (sWord === 'muthanna' || sWord === 'plural') &&
      numberWord(vNum) !== 'mufrad' &&
      before()
    )
      out.push(
        withOverride(
          {
            rule: 'role/fiil#agree:number',
            severity: 'warn',
            target: { edge: verb.edge.id },
            message: `${termLabel('role/fiil')}: before its ${termLabel(subject.role)} it stays ${valueLabel('attr/number', 'mufrad')}, even when the ${termLabel(subject.role)} is ${valueLabel('attr/number', sNum)}; this one is ${valueLabel('attr/number', vNum)}.`,
          },
          verb.edge.overrides,
        ),
      );
  }

  // Objects against the verb's recorded transitivity (spec §7: "up to three by the verb's
  // transitivity"); a verb completed by a حرف جر takes none.
  if (verb) {
    const t = fact(view, verb.node, 'attr/transitivity');
    const max = t === undefined ? undefined : OBJECTS[t];
    const count = kids.filter((k) => k.role === 'role/maful_bih').length;
    if (t && max !== undefined && count > max) {
      const obj = termLabel('role/maful_bih');
      out.push(
        withOverride(
          {
            rule: 'attr/transitivity#objects',
            severity: 'warn',
            target: { node: verb.node.id },
            message: `${termLabel('role/fiil')} recorded ${valueLabel('attr/transitivity', t)} takes ${max ? `at most ${max}` : 'no'} ${obj}; this clause has ${count}.`,
          },
          verb.node.overrides,
        ),
      );
    }
  }
  return out;
}
