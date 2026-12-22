import { transliterate } from '../render/translit.ts';
import styles from './Latin.module.css';

/**
 * A label's Latin reading (مبتدأ → mubtadaʾ), shown under the Arabic when Transliteration is on
 * (`on`, read once by the menu, not per option) and the label's words are known
 * (render/translit.ts). For the eye only: screen readers keep the Arabic name.
 */
export function Latin({ text, on }: { text: string | undefined; on: boolean }) {
  const lat = on && text ? transliterate(text) : null;
  if (!lat) return null;
  return (
    <span className={styles.latin} lang="en-Latn" dir="ltr" aria-hidden="true" data-latin="">
      {lat}
    </span>
  );
}
