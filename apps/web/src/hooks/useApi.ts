import {
  type QueryKey,
  useMutation,
  type UseMutationOptions,
  useQuery,
  type UseQueryOptions,
} from '@tanstack/react-query';

import type { ApiError } from '@/lib/http';

type MutationOpts<TData, TVars> = Omit<UseMutationOptions<TData, ApiError, TVars>, 'mutationFn'>;
type QueryOpts<T> = Omit<UseQueryOptions<T, ApiError, T, QueryKey>, 'queryFn' | 'queryKey'>;

export function useApiMutation<TData, TVars>(
  mutator: (vars: TVars) => Promise<TData>,
  options?: MutationOpts<TData, TVars>,
) {
  return useMutation<TData, ApiError, TVars>({ mutationFn: mutator, ...options });
}

/**
 * Reusable wrappers: typed errors (ApiError), request cancellation via AbortSignal, and app defaults
 * in one place. Domain hooks (useAreas, useMeta, …) are one-liners on top of these.
 */
export function useApiQuery<T>(key: QueryKey, fetcher: (signal: AbortSignal) => Promise<T>, options?: QueryOpts<T>) {
  return useQuery<T, ApiError>({ queryFn: ({ signal }) => fetcher(signal), queryKey: key, ...options });
}
