import { G } from '@tarkeeb/core';
import { useRef, useState } from 'react';
import { signOut, useAccount } from '../app/auth.ts';
import { Button, buttonClass } from '../ui/Button.tsx';
import { Icon } from '../ui/Icon.tsx';
import { DUR, usePresence, useReducedMotion } from '../ui/motion.ts';
import { Popover } from '../ui/Popover.tsx';
import styles from './LibraryPage.module.css';

/** The Library's account button: who is signed in, and Sign out (Book flow, frame A). */
export function AccountMenu() {
  const { account } = useAccount();
  const [open, setOpen] = useState(false);
  const reduced = useReducedMotion();
  const menu = usePresence(open, reduced ? 0 : DUR.fast);
  const button = useRef<HTMLButtonElement>(null);
  const width = G.accountMenu.width;
  const { offsetWidth: size, offsetHeight: height } = button.current ?? {
    offsetWidth: 0,
    offsetHeight: 0,
  };
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  return (
    <span className={styles.anchor}>
      <button
        ref={button}
        type="button"
        aria-label="Account"
        aria-haspopup="dialog"
        aria-expanded={open}
        className={buttonClass('secondary', true, styles.account)}
        // Keep the menu's outside-click from closing it just before this click reopens it.
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="account" size={22} />
      </button>
      {menu.mounted && (
        <Popover
          state={menu.state}
          label="Account"
          top={height + G.contentsPanel.offset}
          left={size - width}
          width={width}
          caretX={width - size / 2}
          onClose={close}
          className={styles.menu}
        >
          <div className={styles.who}>
            <span className={styles.caption}>Signed in</span>
            <span className={styles.username}>{account?.username}</span>
          </div>
          <Button
            variant="ghost"
            className={styles.signOut}
            icon={<Icon name="signOut" />}
            onClick={() => void signOut()}
          >
            Sign out
          </Button>
        </Popover>
      )}
    </span>
  );
}
