/**
 * Advisories (spec §14 tier 2): computed live from the registry, never stored, never blocking.
 * Only overrides are stored, as `{rule, reason?}` on the node or edge; an overridden advisory
 * stays listed, muted, with its reason. Families: content-model and role fit (here), one word's
 * facts against the registry's tables (`leaf.ts`), agreement and transitivity (`agreement.ts`).
 */
import type { CompositionNode } from '../model/doc.ts';
import { makeView, type View, type ViewSpec } from '../model/view.ts';
import {
  type Condition,
  constructionOf,
  isUserTerm,
  roleOf,
  slugOf,
  termLabel,
} from '../registry/index.ts';
import { type Advisory, valueLabel, withOverride } from './advisory.ts';
import { pairAdvisories } from './agreement.ts';
import { roleFit } from './compat.ts';
import { cmMax, cmRequired, cmRoles, contentModel } from './contentModel.ts';
import { valueAdvisories, wordAdvisories } from './leaf.ts';

export type { Advisory };

/** Plain-language description of a failed condition, from its predicate and arguments. */
export function describeCondition(c: Condition): string {
  const list = (x: unknown) =>
    (Array.isArray(x) ? x : [x]).map((v) => termLabel(String(v))).join(' / ');
  switch (c.pred) {
    case 'pred/filler_contains_relation':
      return `expects a ${termLabel(String(c.rel))} inside it, linking to ${String(c.to)
        .replace(/^sibling:/, 'its ')
        .replace(/^relation:/, 'the ')
        .replace(/(role|rel)\/[a-z_]+/g, (m) => termLabel(m))}`;
    case 'pred/filler_cx':
      return `expects a ${list(c.cx)}`;
    case 'pred/filler_class':
    case 'pred/filler_head_class':
      return `expects a ${list(c.class)}`;
    case 'pred/filler_lexgroup':
      return `expects a word of ${list(c.lexgroup)}`;
    case 'pred/filler_attr':
    case 'pred/sibling_attr':
      return `expects ${termLabel(String(c.attr))} = ${String(c.value)}${c.role ? ` on its ${termLabel(String(c.role))}` : ''}`;
    case 'pred/filler_facet':
      return `expects ${termLabel(String(c.facet))} = ${String(c.value)}`;
    case 'pred/filler_has_child_role':
      return `expects a ${list(c.role)} inside it`;
    case 'pred/sibling_class':
      return `expects its ${termLabel(String(c.role))} to be a ${list(c.class)}`;
    case 'pred/governor_attr':
      return `expects its governor's ${termLabel(String(c.attr))} to be ${(Array.isArray(c.value)
        ? c.value
        : [c.value]
      )
        .map((v) => valueLabel(String(c.attr), String(v)))
        .join(' / ')}`;
    case 'pred/not':
      return `not: ${describeCondition(c.of as Condition)}`;
    case 'pred/any':
      return (c.of as Condition[]).map(describeCondition).join(', or ');
    default:
      return c.pred;
  }
}

/** Every advisory in one view of the document. */
export function advisories(
  doc: Parameters<typeof makeView>[0],
  spec: ViewSpec | View = {},
): Advisory[] {
  const view = 'resolve' in spec ? spec : makeView(doc, spec);
  const out: Advisory[] = [];

  for (const n of view.reached) {
    // Custom terms (spec §14): a single info mark, no fit checks.
    if ((n.kind === 'leaf' || n.kind === 'implicit') && n.wordClass && isUserTerm(n.wordClass)) {
      out.push(
        withOverride(
          {
            rule: `${n.wordClass}#custom`,
            severity: 'info',
            target: { node: n.id },
            message: `${termLabel(n.wordClass)} is a custom term, outside the registry.`,
          },
          n.overrides,
        ),
      );
    }
    if (n.kind === 'leaf' || n.kind === 'implicit') {
      // One word's facts against the registry's tables; none for a custom class (spec §14).
      if (!(n.wordClass && isUserTerm(n.wordClass)))
        out.push(...valueAdvisories(n), ...wordAdvisories(view, n));
      continue;
    }
    out.push(...valueAdvisories(n));
    if (n.kind !== 'composition') continue;
    out.push(...compositionAdvisories(view, n));
    out.push(...pairAdvisories(view, n));
  }
  return out;
}

function compositionAdvisories(view: View, n: CompositionNode): Advisory[] {
  const out: Advisory[] = [];
  const kids = view.children(n);
  const cx = constructionOf(n.construction);
  const node = { node: n.id };

  if (n.construction && isUserTerm(n.construction)) {
    out.push(
      withOverride(
        {
          rule: `${n.construction}#custom`,
          severity: 'info',
          target: node,
          message: `${termLabel(n.construction)} is a custom construction, outside the registry.`,
        },
        n.overrides,
      ),
    );
  }

  // حكاية is an escape hatch (gap G12): anything can be quoted, so its use is reported.
  if (n.construction === 'cx/hikaya') {
    out.push(
      withOverride(
        {
          rule: 'cx/hikaya#used',
          severity: 'info',
          target: node,
          message:
            'حكاية quotes its words as they are, without analysing them. Keep it for quoted words and names; for anything else, consider a fuller analysis.',
        },
        n.overrides,
      ),
    );
  }

  // Content-model fit (tools/validate.py): roles not listed, required slots empty, too many.
  const cm = contentModel(cx?.content);
  if (cx && cm) {
    const counts = new Map<string, number>();
    for (const k of kids)
      if (k.role) counts.set(slugOf(k.role), (counts.get(slugOf(k.role)) ?? 0) + 1);
    const allowed = cmRoles(cm);
    for (const k of kids) {
      if (!k.role || isUserTerm(k.role)) continue;
      const slug = slugOf(k.role);
      const r = roleOf(k.role);
      const anyParent =
        r?.parents.includes('any') || (r?.parents.includes('any_clause') && cx.kind === 'clause');
      if (!allowed.has(slug) && !anyParent) {
        out.push(
          withOverride(
            {
              rule: `${cx.id}#unexpected:${slug}`,
              severity: 'info',
              target: { edge: k.edge.id },
              message: `${termLabel(cx.id)} does not list ${termLabel(k.role)} among its parts.`,
            },
            k.edge.overrides,
          ),
        );
      }
    }
    // A part with no role may be the one that fills a slot (a box labelled by its word type
    // alone, as the book writes «حرف جر»: labelling flow v3): unknown is not wrong, so a missing
    // slot is said only when every child has a role.
    const unroled = kids.some((k) => !k.role);
    for (const slug of cmRequired(cm)) {
      if (!counts.get(slug) && !unroled) {
        out.push(
          withOverride(
            {
              rule: `${cx.id}#missing:${slug}`,
              severity: 'warn',
              target: node,
              message: `${termLabel(cx.id)} usually has a ${termLabel(`role/${slug}`)}.`,
            },
            n.overrides,
          ),
        );
      }
    }
    const max = cmMax(cm);
    for (const [slug, k] of counts) {
      const m = max.get(slug);
      if (m !== undefined && k > m) {
        out.push(
          withOverride(
            {
              rule: `${cx.id}#max:${slug}`,
              severity: 'warn',
              target: node,
              message: `${termLabel(cx.id)} lists at most ${m} ${termLabel(`role/${slug}`)}; this one has ${k}.`,
            },
            n.overrides,
          ),
        );
      }
    }
  }

  // Role edges: unassigned roles, custom roles, and what the filler is (spec §7).
  for (const k of kids) {
    const edge = { edge: k.edge.id };
    if (!k.role) continue;
    if (isUserTerm(k.role)) {
      out.push(
        withOverride(
          {
            rule: `${k.role}#custom`,
            severity: 'info',
            target: edge,
            message: `${termLabel(k.role)} is a custom role, outside the registry.`,
          },
          k.edge.overrides,
        ),
      );
      continue;
    }
    const role = roleOf(k.role);
    if (!role) continue;
    const fit = roleFit(view, role, k.node, n.id);
    if (fit.fit === 'unlisted' && k.node.kind !== 'choice') {
      const what =
        k.node.kind === 'composition'
          ? termLabel(k.node.construction) || 'this group'
          : termLabel(k.node.wordClass) || 'this word';
      // Untyped groups and unclassified words: nothing known yet, so nothing to say.
      if (
        (k.node.kind === 'composition' && k.node.construction) ||
        (k.node.kind !== 'composition' && k.node.wordClass)
      ) {
        out.push(
          withOverride(
            {
              rule: `${role.id}#accepts`,
              severity: 'info',
              target: edge,
              message: `The registry does not list ${what} as a ${termLabel(role.id)}.`,
            },
            k.edge.overrides,
          ),
        );
      }
    }
    fit.failed.forEach((c, i) => {
      out.push(
        withOverride(
          {
            rule: `${role.id}#requires[${i}]`,
            severity: 'warn',
            target: edge,
            message: `${termLabel(role.id)}: ${describeCondition(c)}.`,
          },
          k.edge.overrides,
        ),
      );
    });
  }
  return out;
}

/** Open (not overridden) advisories, for the count on the card. */
export const openAdvisories = (xs: Advisory[]) => xs.filter((a) => !a.overridden);
