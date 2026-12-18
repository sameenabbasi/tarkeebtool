import { useQuery } from '@tanstack/react-query';
import { saveNow } from '../editor/useAutosave.ts';
import { type Account, api } from './api.ts';
import { forgetSentence } from './lastSentence.ts';
import { ME, queryClient } from './queryClient.ts';

/** Who is signed in: `undefined` while asking the server, `null` when no one is. */
export function useAccount() {
  const me = useQuery({ queryKey: ME, queryFn: api.me, staleTime: Number.POSITIVE_INFINITY });
  return { account: me.data?.user, error: me.error, retry: me.refetch };
}

/** Drop every cached answer but "who is signed in": none of it may show for another learner. */
const forgetData = () => queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== ME[0] });

/** After signing in or up: the app opens on this learner's work, fetched fresh. */
export function signedIn(account: Account) {
  forgetData();
  queryClient.setQueryData(ME, { user: account });
}

/** Back to the sign-in form; the screens unmount first, then their data is dropped. */
export function signedOut() {
  queryClient.setQueryData(ME, { user: null });
  forgetData();
  forgetSentence();
}

export async function signOut() {
  // The last edit is saved while the session still stands.
  await saveNow();
  // Signed out on this browser even if the server can't be reached.
  await api.signOut().catch(() => undefined);
  signedOut();
}
