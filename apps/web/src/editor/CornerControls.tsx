import { useId } from 'react';
import { Link } from 'react-router';
import { signOut, useAccount } from '../app/auth.ts';
import { useSettings } from '../app/settings.ts';
import type { Theme } from '../app/settingsStorage.ts';
import { Button, buttonClass } from '../ui/Button.tsx';
import { Switch } from '../ui/Switch.tsx';
import forms from '../vocab/forms.module.css';
import styles from './CornerControls.module.css';

const THEME_CHOICES: { id: Theme; label: string }[] = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'system', label: 'Match device' },
];

/** Shared by the Settings popover and the Settings page in the phone's ⋯ menu. */
export function SettingsPanel({ caption = true }: { caption?: boolean }) {
  const { suggestions, generatedText, groupColours, transliteration, theme, set } = useSettings();
  const { account } = useAccount();
  const themeId = useId();
  return (
    <>
      {caption && <h2 className={styles.caption}>Settings</h2>}
      <SettingSwitch
        label="Suggestions"
        hint="Suggest مقدم / مؤخر where the word order differs from the construction’s. You always decide."
        checked={suggestions}
        onChange={(suggestions) => set({ suggestions })}
      />
      <SettingSwitch
        label="Generated text"
        hint="Show I’rab, Tarkib and Sarf below the diagram."
        checked={generatedText}
        onChange={(generatedText) => set({ generatedText })}
      />
      <SettingSwitch
        label="Colour by construction"
        hint="Give the parts of one construction one colour (كان, its اسم and its خبر), instead of colouring by case."
        checked={groupColours}
        onChange={(groupColours) => set({ groupColours })}
      />
      <SettingSwitch
        label="Transliteration"
        hint="Show each Arabic label in Latin letters too (مبتدأ · mubtadaʾ)."
        checked={transliteration}
        onChange={(transliteration) => set({ transliteration })}
      />
      <div className={styles.theme}>
        <span id={themeId} className={styles.rowLabel}>
          Theme
        </span>
        <fieldset className={forms.segmented} aria-labelledby={themeId}>
          {THEME_CHOICES.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`${forms.segment} ${styles.themeChoice} m-state`}
              aria-pressed={theme === t.id}
              onClick={() => set({ theme: t.id })}
            >
              {t.label}
            </button>
          ))}
        </fieldset>
      </div>
      <div className={styles.row}>
        <div className={styles.rowText}>
          <span className={styles.rowLabel}>My terms</span>
          <span className={styles.rowHint}>
            Your own roles, constructions and word classes, for what the registry has no name for.
          </span>
        </div>
        <Link to="/terms" className={buttonClass('secondary')}>
          Open
        </Link>
      </div>
      <div className={`${styles.row} ${styles.account}`}>
        <div className={styles.rowText}>
          <span className={styles.rowLabel}>{account?.username}</span>
          <span className={styles.rowHint}>
            Signed in. Your analyses, notes, vocab bank and terms are kept under this account.
          </span>
        </div>
        <Button className={styles.rowAction} onClick={() => void signOut()}>
          Sign out
        </Button>
      </div>
    </>
  );
}

function SettingSwitch({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const labelId = useId();
  const hintId = useId();
  return (
    <div className={styles.row}>
      <div className={styles.rowText}>
        <span id={labelId} className={styles.rowLabel}>
          {label}
        </span>
        <span id={hintId} className={styles.rowHint}>
          {hint}
        </span>
      </div>
      <Switch
        checked={checked}
        onChange={onChange}
        aria-labelledby={labelId}
        aria-describedby={hintId}
      />
    </div>
  );
}
