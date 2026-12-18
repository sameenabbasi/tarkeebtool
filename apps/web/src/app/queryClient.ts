import { QueryClient } from '@tanstack/react-query';

export const ME = ['me'] as const;

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
});
