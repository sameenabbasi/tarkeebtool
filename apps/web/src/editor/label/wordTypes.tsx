import {
  classOf,
  labelOf,
  type Part,
  registry,
  rootClass,
  stillOffered,
  TARKIB,
  TYPE_CLASS,
  type WordClass,
  type WordType,
} from '@tarkeeb/core';
import { Latin } from '../../ui/Latin.tsx';
import type { SearchGroup, SearchOption } from '../../ui/SearchMenu.tsx';
import styles from './LabelPopover.module.css';

export const ROOT_TYPES = ['ism', 'fiil', 'harf'] as const;
export const rootLabel = (type: WordType) => classOf(TYPE_CLASS[type])?.ar;

const details = stillOffered(registry.classes).filter((c) => c.parent);
export const detailedTypes = (type: WordType | undefined) =>
  details.filter((c) => type === rootClass(c.id));

export function wordTypeGroup(options: SearchOption[]): SearchGroup {
  const name = 'الصرف';
  return {
    id: 'types',
    name,
    head: (
      <span lang="ar" dir="rtl" className={styles.groupAr}>
        {name}
      </span>
    ),
    options,
  };
}

export function typeOption(
  c: WordClass,
  part: Part,
  sameName = false,
  translit = false,
): SearchOption {
  const label = labelOf(c, TARKIB);
  const chip = (
    <span lang="ar" dir="rtl" className={styles.chipLabel}>
      <span>{label}</span>
      {sameName && (
        <span className={styles.chipKind} aria-hidden="true">
          نوع
        </span>
      )}
    </span>
  );
  return {
    id: c.id,
    name: `${label}, word type`,
    current: part.wordClass === c.id,
    className: `${styles.chip} ${styles.chipType}`,
    data: { 'data-kind': 'type' },
    label: translit ? (
      <span className={styles.chipStack}>
        {chip}
        <Latin text={label} on />
      </span>
    ) : (
      chip
    ),
  };
}
