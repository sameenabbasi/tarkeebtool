import { App } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Share } from '@capacitor/share';

type ApiPath = `/api/${string}`;
export type WriteMethod = 'POST' | 'PUT' | 'DELETE';

interface TarkeebPlugin {
  request(input: {
    path: ApiPath;
    method: 'GET' | WriteMethod;
    body?: string;
  }): Promise<{ status: number; body: string }>;
  prepareExport(input: { name: string; text: string }): Promise<{ uri: string }>;
}

const bridge = registerPlugin<TarkeebPlugin>('Tarkeeb');

// Exported SVGs can be opened on another device, outside the app's localhost origin.
export const publicOrigin = () =>
  Capacitor.isNativePlatform() ? 'https://tarkeeb.nasirk.ca' : window.location.origin;

export async function nativeRequest(
  path: ApiPath,
  method: 'GET' | WriteMethod = 'GET',
  body?: string,
) {
  const response = await bridge.request(
    body === undefined ? { path, method } : { path, method, body },
  );
  return new Response(response.body || null, {
    status: response.status,
    statusText: `HTTP ${response.status}`,
  });
}

export async function shareFile(name: string, text: string) {
  try {
    const { uri } = await bridge.prepareExport({ name, text });
    await Share.share({ files: [uri], title: name });
  } catch (error) {
    // Both versions of @capacitor/share reject on a normal dismissal.
    if (error instanceof Error && error.message === 'Share canceled') return;
    window.alert(`Could not share ${name}. Check your storage and try again.`);
  }
}

let watching = false;

export function watchNative(save: () => Promise<void>) {
  if (watching || !Capacitor.isNativePlatform()) return;
  watching = true;
  void App.addListener('pause', save);
  if (Capacitor.getPlatform() === 'android') {
    void App.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack) window.history.back();
      else void App.minimizeApp();
    });
  }
}
