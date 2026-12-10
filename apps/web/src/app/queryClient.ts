import { QueryClient } from '@tanstack/react-query';

import { ApiError } from '@/lib/http';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      // Retry network/5xx errors, never 4xx (a bad request will not get better).
      retry: (count, e) => count < 2 && !(e instanceof ApiError && e.status != null && e.status < 500),
    },
  },
});
