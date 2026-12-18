import { afterEach, describe, expect, it } from 'vitest';
import {
  alsoAllowedIn,
  canFill,
  focusGraph,
  focusSummary,
  grammarGraph,
  graphTermOf,
  usesOf,
  viewGraph,
  viewText,
} from '../src/grammar-graph/index.ts';
import { applyOverlay, type Construction, constructionOf } from '../src/registry/index.ts';

const role = 'user/role/extra';
const cx = 'cx/jar_majrur';

describe('grammar graphs after a learner changes My terms', () => {
  afterEach(() => applyOverlay([]));

  it('adds a dashed slot for a custom role, then drops it from both indexes on removal', () => {
    const before = usesOf(cx);
    expect(graphTermOf(role)).toBeUndefined();
    applyOverlay([
      { id: role, kind: 'role', ar: 'خاص', family: 'fam/majrurat', parents: [cx, 'any'] },
    ]);
    expect(usesOf(role).usedIn).toContainEqual(expect.objectContaining({ id: cx, line: 'dashed' }));
    expect(usesOf(cx).filledBy).toContainEqual(
      expect.objectContaining({ id: role, line: 'dashed' }),
    );
    expect(graphTermOf(role)).toMatchObject({ usedIn: 2, takes: 0 });
    const diagram = viewGraph({ kind: 'construction', id: cx });
    expect(diagram.nodes).toContainEqual(
      expect.objectContaining({ key: role, sub: 'listed by the role' }),
    );
    expect(diagram.edges).toContainEqual(
      expect.objectContaining({ source: cx, target: `slot:${role}`, line: 'dashed' }),
    );
    expect(alsoAllowedIn(constructionOf(cx) as Construction).map((r) => r.id)).not.toContain(role);
    expect(grammarGraph().edges).toContainEqual(
      expect.objectContaining({ source: cx, target: role, line: 'dashed' }),
    );
    // Folding it together with the required مجرور keeps the solid line and the extra role's note.
    const folded = grammarGraph({ families: new Set() });
    expect(folded.edges).toContainEqual(
      expect.objectContaining({
        source: cx,
        target: 'fam/majrurat',
        line: 'solid',
        title: expect.stringContaining(role),
      }),
    );
    applyOverlay([]);
    expect(usesOf(cx)).toEqual(before);
    expect(graphTermOf(role)).toBeUndefined();
  });

  it('gives an unconnected role an Arabic-only heading, a negative answer and two placeholders', () => {
    applyOverlay([{ id: role, kind: 'role', ar: 'خاص', family: 'fam/unknown' }]);
    const view = { kind: 'focus', id: role } as const;
    expect(viewText(view)).toMatchObject({
      title: 'خاص',
      subtitle: ['Used in no construction · takes nothing · no case'],
    });
    expect(canFill(role, 'cat/ism')).toMatchObject({
      verdict: 'no',
      body: 'Nothing fills a خاص in the registry.',
    });
    const g = focusGraph(role);
    expect(g.nodes.filter((n) => n.placeholder).map((n) => n.en)).toEqual([
      'Used in no construction',
      'Takes nothing',
    ]);
    expect(g.edges).toEqual([
      expect.objectContaining({ source: 'empty:used', target: role, hidden: true }),
      expect.objectContaining({ source: role, target: 'empty:fills', hidden: true }),
    ]);
  });

  it('can draw a user construction without a content model, and a class without defaults', () => {
    const id = 'user/cx/phrase';
    applyOverlay([
      { id, kind: 'cx', ar: 'تركيب' },
      { id: 'user/class/word', kind: 'class', ar: 'كلمة' },
    ]);
    const view = { kind: 'construction', id } as const;
    expect(viewText(view).subtitle).toEqual([
      `${id} · phrase · engineering · fills: none (root) · order: free`,
      'Content model: ',
    ]);
    expect(viewGraph(view).nodes.map((n) => n.id)).toEqual([id]);
    expect(focusSummary(id)).toBe('Taken by no role · takes nothing · phrase');
    expect(focusSummary('user/class/word')).toBe('Taken by no role');
    expect(canFill('role/majrur', 'user/class/word').verdict).toBe('no');
  });
});
