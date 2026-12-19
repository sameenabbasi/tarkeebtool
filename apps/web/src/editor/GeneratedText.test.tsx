import {
  type AnalysisDoc,
  irab,
  makeView,
  type NarrativeLine,
  narrative,
  sarf,
} from '@tarkeeb/core';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { examples } from '../app/examples.ts';
import { MEDIA } from '../ui/breakpoints.ts';
import { GeneratedText } from './GeneratedText.tsx';

const doc = examples.ex01 as NonNullable<typeof examples.ex01>;
const view = makeView(doc);

describe('GeneratedText', () => {
  it("renders one RTL Arabic line per i'rab line", () => {
    render(
      <GeneratedText
        irab={irab(doc, view)}
        narrative={narrative(doc, view)}
        sarf={[]}
        tab="irab"
        onTab={() => {}}
      />,
    );
    const list = screen.getByRole('list', { name: "I'rab, word by word" });
    expect(list.getAttribute('dir')).toBe('rtl');
    expect(list.getAttribute('lang')).toBe('ar');
    const items = screen.getAllByRole('listitem').map((li) => li.textContent?.trim());
    expect(items).toEqual(irab(doc, view).map((l) => l.text));
  });

  it('renders the tarkīb narrative, line for line', () => {
    render(
      <GeneratedText
        irab={irab(doc, view)}
        narrative={narrative(doc, view)}
        sarf={[]}
        tab="tarkib"
        onTab={() => {}}
      />,
    );
    const list = screen.getByRole('list', { name: 'Tarkib, bottom-up' });
    const items = within(list)
      .getAllByRole('listitem')
      .map((li) => li.textContent?.trim());
    expect(items.at(-1)).toBe(
      'The فعل (Verb) along with its فاعل (Doer) and مفعول به (Object) join up to become a جملة فعلية خبرية ابتدائية (Verbal Clause).',
    );
    expect(items).toHaveLength(narrative(doc, view).length);
  });
});

describe('GeneratedText, the «الصرف» tab (docs/HANDOFF-sarf.md §6)', () => {
  /** ex01 with كِتَابَ recorded as an active participle, its source verb, bāb and wazn. */
  const withForms = (): AnalysisDoc => {
    const d = structuredClone(doc);
    const n = d.nodes['ex01:n3'];
    if (n?.kind !== 'leaf') throw new Error('no leaf');
    n.wordClass = 'class/ism_fail';
    n.attrs = {
      ...n.attrs,
      'attr/lemma': 'كتب',
      'attr/verb_form': 'bab/a_u',
      'attr/wazn': 'فعال',
    };
    return d;
  };
  const card = (d: AnalysisDoc, tab: 'irab' | 'sarf', onTab = () => {}) => {
    const v = makeView(d);
    return render(
      <GeneratedText
        irab={irab(d, v)}
        narrative={narrative(d, v)}
        sarf={sarf(d, v)}
        tab={tab}
        onTab={onTab}
      />,
    );
  };

  it('is the third tab, there even when no word has a line', () => {
    let picked = '';
    card(doc, 'irab', ((t: string) => {
      picked = t;
    }) as () => void);
    const tabs = screen.getAllByRole('tab').map((t) => t.textContent);
    expect(tabs).toEqual(["الإعرابI'rab", 'التركيبTarkib', 'الصرفSarf']);
    fireEvent.click(screen.getByRole('tab', { name: /Sarf/ }));
    expect(picked).toBe('sarf');
  });

  it('says so in one muted line while no word records its form', () => {
    card(doc, 'sarf');
    expect(screen.queryByRole('list', { name: 'Sarf, word by word' })).toBeNull();
    expect(screen.getByText(/No word has its form recorded yet/).textContent).toBe(
      'No word has its form recorded yet: add it in the Inspector’s الصرف Sarf section.',
    );
  });

  it("lists a line per word that records its form, as the I'rab lists its lines", () => {
    const d = withForms();
    card(d, 'sarf');
    const list = screen.getByRole('list', { name: 'Sarf, word by word' });
    expect(list.getAttribute('dir')).toBe('rtl');
    expect(list.getAttribute('lang')).toBe('ar');
    const items = within(list)
      .getAllByRole('listitem')
      .map((li) => li.textContent?.trim());
    expect(items).toEqual(['كِتَابَ: اسم فاعل من كتب، باب نصر، وزنه فعال.']);
    // The word in bold, in its case's colour, as on an I'rab line.
    expect(within(list).getByText('كِتَابَ:').tagName).toBe('B');
  });
});

describe('GeneratedText motion (§5d row 13)', () => {
  const lines = irab(doc, view);
  const at = (ls: typeof lines) => (
    <GeneratedText irab={ls} narrative={[]} sarf={[]} tab="irab" onTab={() => {}} />
  );

  it('keeps a removed line in place, marked to exit, then drops it', async () => {
    const { act } = await import('@testing-library/react');
    vi.useFakeTimers();
    const { rerender, container } = render(at(lines));
    rerender(at(lines.slice(1)));
    const exiting = container.querySelectorAll('li[data-exit]');
    expect(exiting).toHaveLength(1);
    expect(exiting[0]?.textContent?.trim()).toBe(lines[0]?.text);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(container.querySelectorAll('li[data-exit]')).toHaveLength(0);
    expect(container.querySelectorAll('li')).toHaveLength(lines.length - 1);
    vi.useRealTimers();
  });

  it('hides just the removed narrative note when two notes share a node', () => {
    const first: NarrativeLine = { nodeId: 'choice', kind: 'note', text: 'Another reading.' };
    const second = { ...first, text: 'A third reading.' };
    const notes = (items: NarrativeLine[]) => (
      <GeneratedText irab={[]} narrative={items} sarf={[]} tab="tarkib" onTab={() => {}} />
    );
    const { rerender } = render(notes([first, second]));
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    rerender(notes([first]));
    expect(screen.getByRole('listitem').textContent).toBe(first.text);
    expect(screen.getByText(second.text).closest('li')?.getAttribute('aria-hidden')).toBe('true');
    rerender(notes([first, second]));
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      first.text,
      second.text,
    ]);
  });

  it('drops removed lines immediately with reduced motion', ({ onTestFinished }) => {
    vi.stubGlobal('matchMedia', (query: string) =>
      Object.assign(new EventTarget(), { matches: query === MEDIA.reducedMotion }),
    );
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    const { rerender } = render(at(lines));
    rerender(at([]));
    expect(screen.queryAllByRole('listitem', { hidden: true })).toHaveLength(0);
  });

  it('crossfades a changed line in the same list item', () => {
    const { rerender, container } = render(at(lines));
    const first = lines[0] as (typeof lines)[number];
    rerender(at([{ ...first, body: 'تغيّر', text: `${first.label}: تغيّر` }, ...lines.slice(1)]));
    expect(container.querySelectorAll('li')).toHaveLength(lines.length);
    const li = container.querySelector('li') as HTMLElement;
    expect(li.querySelector('[data-xfade-old]')?.textContent).toContain(first.body);
    expect(li.querySelector('[data-xfade-new]')?.textContent).toContain('تغيّر');
  });
});
