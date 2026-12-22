import '@fontsource/amiri/400.css';
import '@fontsource/amiri/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import './styles/global.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';
import { watchNative } from './app/mobile.ts';
import { watchTheme } from './app/theme.ts';
import { saveNow } from './editor/useAutosave.ts';
import { watchKeyboard } from './ui/keyboard.ts';

const root = document.getElementById('root');
if (!root) throw new Error('#root missing');
// The phone's keyboard, for the sheets, the action bar and the toast (docs/HANDOFF-mobile.md §4j).
watchKeyboard();
watchTheme();
watchNative(saveNow);

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
