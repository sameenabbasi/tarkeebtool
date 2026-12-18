import { Capacitor } from '@capacitor/core';
import { shareFile } from '../app/mobile.ts';

/** Native share sheet in the installed app, a temporary download link in the browser. */
export function download(name: string, text: string, type: string) {
  if (Capacitor.isNativePlatform()) return shareFile(name, text);
  const url = URL.createObjectURL(new Blob([text], { type }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  URL.revokeObjectURL(url);
}
