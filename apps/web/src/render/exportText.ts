import {
  type AnalysisDoc,
  type Id,
  irab,
  narrative,
  sarf,
  sarfHeading,
  surfaceText,
  type View,
} from '@tarkeeb/core';

/**
 * The generated text as plain text (export, copy): the sentence, then the iʿrāb word by word,
 * then the tarkīb narrative bottom-up, then the «الصرف» section when a word records its form
 * (docs/HANDOFF-sarf.md §6), as the Generated text card shows them; the learner's notes last.
 */
export function exportText(
  doc: AnalysisDoc,
  view: View,
  notes: Readonly<Record<Id, { text: string }>> = {},
): string {
  const lines = irab(doc, view).filter((l) => l.body !== '.');
  const story = narrative(doc, view);
  const forms = sarf(doc, view);
  return [
    doc.source.text,
    '',
    'الإعراب',
    ...lines.map((l) => l.text),
    '',
    'Tarkib',
    ...story.map((l) => l.text),
    '',
    ...(forms.length ? [sarfHeading(), ...forms.map((l) => l.text), ''] : []),
    // The learner's own notes, on what is still in the analysis.
    ...(() => {
      const mine = Object.entries(notes).filter(([id, n]) => n.text && doc.nodes[id]);
      return mine.length
        ? [
            'Notes',
            ...mine.map(([id, n]) => `${surfaceText(view, view.resolve(id))}: ${n.text}`),
            '',
          ]
        : [];
    })(),
  ].join('\n');
}
