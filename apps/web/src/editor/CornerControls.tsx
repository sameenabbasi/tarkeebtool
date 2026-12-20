import { useId } from 'react';
import { Link } from 'react-router';
import { signOut, useAccount } from '../app/auth.ts';
import { useSettings } from '../app/settings.ts';
import { Button, buttonClass } from '../ui/Button.tsx';
import { Switch } from '../ui/Switch.tsx';
import styles from './CornerControls.module.css';

/** Shared by the Settings popover and the Settings page in the phone's ⋯ menu. */
export function SettingsPanel({ caption = true }: { caption?: boolean }) {
  const { suggestions, generatedText, groupColours, transliteration, oneLabel, set } =
    useSettings();
  const { account } = useAccount();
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
        label="One label per word"
        hint="Show each word’s most specific label (حرف استئناف, not حرف and حرف استئناف) and each group’s role, with a bracket under every word."
        checked={oneLabel}
        onChange={(oneLabel) => set({ oneLabel })}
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
