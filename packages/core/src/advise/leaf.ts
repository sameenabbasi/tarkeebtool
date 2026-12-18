/**
 * Advisories on one word (registry 0.3; docs/sarf-research.md §4, "Consistency on one word"):
 * the facts the learner recorded, read against the registry's tables. The sign against the
 * declension class (declensions.yaml), a visible or estimated vowel and its reason and place
 * against the ending (`estimates`), an attribute against the classes it applies to, a value
 * against the attribute's values. Each reads only what was recorded and is silent where a fact
 * it needs is missing or the table's answer is uncertain (spec §14: unknown is not wrong).
 * Values are never checked by integrity (I1–I8): a stray value is advice, like the rest.
 */

import type { ImplicitNode, LeafNode, Node } from '../model/doc.ts';
import type { View } from '../model/view.ts';
import {
  attributeOf,
  babOf,
  findValue,
  isUserTerm,
  lexgroupOf,
  registry,
  rootClass,
  termLabel,
} from '../registry/index.ts';
import { choosableValues, coversClass, staleAttrs, valuesFor } from '../sarf/attributes.ts';
import {
  declensionOf,
  estimateFor,
  expectedSign,
  isBuilt,
  type State,
} from '../sarf/declension.ts';
import { type Advisory, valueLabel, withOverride } from './advisory.ts';

type Word = LeafNode | ImplicitNode;

const str = (n: Node, key: string) => {
  const v = n.attrs?.[key];
  return typeof v === 'string' ? v : undefined;
};

/** The word's class, when it is a registry class (a custom class gets no fit advice). */
const registryClass = (n: Node) =>
  (n.kind === 'leaf' || n.kind === 'implicit') && n.wordClass && !isUserTerm(n.wordClass)
    ? n.wordClass
    : undefined;

const or = (xs: string[]) =>
  xs.length <= 2 ? xs.join(' or ') : `${xs.slice(0, -1).join(', ')} or ${xs.at(-1)}`;

/** Every advisory on one word. */
export function wordAdvisories(view: View, n: Word): Advisory[] {
  const out = [...appliesAdvisories(n), ...signAdvisories(view, n), ...endingAdvisories(view, n)];
  return out.map((a) => withOverride(a, n.overrides));
}

/** `<attr>#applies`: an attribute recorded on a class it is not for (what `setTypeOp` clears). */
function appliesAdvisories(n: Word): Advisory[] {
  const cls = registryClass(n);
  if (!cls) return [];
  return staleAttrs(n).map((id) => {
    const a = attributeOf(id);
    // A verb's class takes it, but the verb is recorded جامد (ṣarf's scope): say so.
    const frozen =
      a?.mutamakkin && coversClass(a.applies_to, cls) && rootClass(cls) === 'fiil'
        ? ` ${valueLabel('attr/conjugability', 'jamid')}`
        : '';
    return {
      rule: `${id}#applies`,
      severity: 'info',
      target: { node: n.id },
      message: `${termLabel(id)} does not apply to a ${termLabel(cls)}${frozen}.`,
    };
  });
}

/**
 * `<attr>#value`: a value that is not one of the attribute's choosable values for the class (a
 * heading, a value for other classes, or none of its values), or a `values_from` id that does not
 * resolve and is not the learner's own (`user/…`). Open attributes take any value. Any node may
 * carry these; a part with no registry class is checked against every value.
 */
export function valueAdvisories(n: Node): Advisory[] {
  const cls = registryClass(n);
  const stale = new Set(cls ? staleAttrs(n as Word) : []);
  const out: Advisory[] = [];
  for (const [id, raw] of Object.entries(n.attrs ?? {})) {
    const a = attributeOf(id);
    if (!a || a.open || stale.has(id)) continue;
    const vs = Array.isArray(raw) ? raw : [raw];
    let message: string | undefined;
    if (a.values_from) {
      const resolves = (v: string) =>
        isUserTerm(v) || !!(a.values_from === 'bab' ? babOf(v) : lexgroupOf(v));
      const bad = vs.find((v) => !resolves(v));
      if (bad) message = `«${bad}» is not a ${termLabel(id)} the registry knows.`;
    } else if (a.values?.length) {
      const offered = new Set(choosableValues(cls ? valuesFor(a, cls) : a.values).map((v) => v.id));
      const bad = vs.find((v) => !offered.has(v));
      const found = bad === undefined ? undefined : findValue(a.values, bad);
      if (bad !== undefined)
        message = !found
          ? `«${bad}» is not one of the values of ${termLabel(id)}.`
          : found.heading
            ? `${termLabel(id)}: ${found.ar} is a heading; choose one of the values under it.`
            : `${termLabel(id)}: ${found.ar} is not for a ${termLabel(cls)}.`;
    }
    if (message)
      out.push({ rule: `${id}#value`, severity: 'info', target: { node: n.id }, message });
  }
  return out.map((x) => withOverride(x, n.overrides));
}

/**
 * `attr/irab_sign#declension`: the recorded sign is not one the word's declension class allows in
 * the recorded state. Needs the state, the sign, and a class the recorded facts settle
 * (`declensionOf(…).certain`); says what the class takes.
 */
function signAdvisories(view: View, n: Word): Advisory[] {
  const state = str(n, 'attr/inflection_state') as State | undefined;
  const sign = str(n, 'attr/irab_sign');
  if (!state || !sign) return [];
  const hit = declensionOf(view, n.id, state);
  if (!hit?.certain) return [];
  const e = expectedSign(hit.decl, state);
  if (!e) return [];
  const signs = [e.sign, ...e.also];
  if (signs.includes(sign)) return [];
  const takes = or(signs.map((s) => valueLabel('attr/irab_sign', s)));
  return [
    {
      rule: 'attr/irab_sign#declension',
      severity: 'warn',
      target: { node: n.id },
      message: `${termLabel(hit.decl.id)} takes ${takes} in ${valueLabel('attr/inflection_state', state)}, not ${valueLabel('attr/irab_sign', sign)}.`,
    },
  ];
}

const formOf = (sign: string) => findValue(attributeOf('attr/irab_sign')?.values, sign)?.form;

/**
 * Is the word's sign in `state` a vowel? From the recorded sign, else from a settled declension
 * class. Undefined when neither says: a letter sign (ثبوت النون, the dual's alif) is never hidden,
 * so the ending's estimate applies only to a vowel.
 */
function vowelSign(view: View, n: Word, state: State): boolean | undefined {
  const sign = str(n, 'attr/irab_sign');
  if (sign) {
    const f = formOf(sign);
    return f ? f === 'vowel' : undefined;
  }
  const hit = declensionOf(view, n.id, state);
  const e = hit?.certain ? expectedSign(hit.decl, state) : undefined;
  if (!e) return undefined;
  const forms = [e.sign, ...e.also].map(formOf);
  if (forms.every((f) => f === 'vowel')) return true;
  if (forms.every((f) => f && f !== 'vowel')) return false;
  return undefined;
}

/** The reasons the estimates table gives; any other hides the vowel by context, not by ending. */
const TABLE_REASONS = new Set(registry.estimates.map((e) => e.reason));

/**
 * `attr/inflection_kind#ending`, `attr/taqdir_reason#ending`, `attr/sign_place#ending`: the
 * recorded ending (or the recorded reason, for ياء المتكلم) settles through `estimateFor` whether
 * the vowel of the recorded state is visible or estimated, why, and where; a recorded kind, reason
 * or place that says otherwise is noted. An ending with no row (صحيح الآخر، ممدود) shows its vowel.
 * Silent for a built word, for a sign that is not a vowel, for a vowel hidden by its context (an
 * extra حرف جر, حكاية, the neighbour's vowel), and where ياء المتكلم and the ending's own row
 * disagree, since the books word that case either way.
 */
function endingAdvisories(view: View, n: Word): Advisory[] {
  const state = str(n, 'attr/inflection_state') as State | undefined;
  const ending = str(n, 'attr/ending');
  const reason = str(n, 'attr/taqdir_reason');
  if (!state || isBuilt(n) || (!ending && !reason)) return [];
  if (reason && !TABLE_REASONS.has(reason)) return [];
  if (vowelSign(view, n, state) !== true) return [];
  const est = estimateFor({ ending, reason }, state);
  if (!est && !ending) return [];
  if (est?.ending && reason && reason !== est.reason) {
    const own = estimateFor({ reason }, state);
    if (own && own.hidden !== est.hidden) return [];
  }
  const hidden = est?.hidden ?? false;
  const subject = est?.ending
    ? valueLabel('attr/ending', est.ending)
    : est
      ? valueLabel('attr/taqdir_reason', est.reason)
      : valueLabel('attr/ending', ending as string);
  const stateSaid = valueLabel('attr/inflection_state', state);
  const out: Advisory[] = [];
  const kind = str(n, 'attr/inflection_kind');
  const want = hidden ? 'muqaddar' : 'zahir';
  if ((kind === 'zahir' || kind === 'muqaddar') && kind !== want)
    out.push({
      rule: 'attr/inflection_kind#ending',
      severity: 'warn',
      target: { node: n.id },
      message: `${subject}: in ${stateSaid} its vowel is ${valueLabel('attr/inflection_kind', want)}, not ${valueLabel('attr/inflection_kind', kind)}.`,
    });
  if (est && hidden && reason && reason !== est.reason)
    out.push({
      rule: 'attr/taqdir_reason#ending',
      severity: 'warn',
      target: { node: n.id },
      message: `${subject}: its vowel in ${stateSaid} is hidden for ${valueLabel('attr/taqdir_reason', est.reason)}, not ${valueLabel('attr/taqdir_reason', reason)}.`,
    });
  const place = str(n, 'attr/sign_place');
  if (est && hidden && place && !est.places.includes(place))
    out.push({
      rule: 'attr/sign_place#ending',
      severity: 'warn',
      target: { node: n.id },
      message: `${subject}: its hidden vowel is said ${or(est.places.map((p) => valueLabel('attr/sign_place', p)))}, not ${valueLabel('attr/sign_place', place)}.`,
    });
  return out;
}
