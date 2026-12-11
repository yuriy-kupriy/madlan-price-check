import type { CheckRequest, CheckResponse } from '@madlan/shared';

import { useMutation, useQuery } from '@tanstack/react-query';

import { endpoints } from '@/api/endpoints';
import type { ApiError } from '@/lib/http';

// Reference data only changes on redeploy: never refetch within a session.
const STATIC = { gcTime: Infinity, staleTime: Infinity } as const;

export const useAreas = () =>
  useQuery<Awaited<ReturnType<typeof endpoints.areas>>, ApiError>({
    queryFn: ({ signal }) => endpoints.areas(signal),
    queryKey: ['areas'],
    ...STATIC,
  });

export const useQuarters = () =>
  useQuery<Awaited<ReturnType<typeof endpoints.quarters>>, ApiError>({
    queryFn: ({ signal }) => endpoints.quarters(signal),
    queryKey: ['quarters'],
    ...STATIC,
  });

export const useParsedText = (text: string) =>
  useQuery<Awaited<ReturnType<typeof endpoints.parse>>, ApiError>({
    enabled: !!text,
    queryFn: ({ signal }) => endpoints.parse(text, signal),
    queryKey: ['parse', text],
    retry: 0,
    staleTime: Infinity,
  });

export const useMeta = () =>
  useQuery<Awaited<ReturnType<typeof endpoints.meta>>, ApiError>({
    queryFn: ({ signal }) => endpoints.meta(signal),
    queryKey: ['meta'],
    ...STATIC,
  });

export const useDataQuality = () =>
  useQuery<Awaited<ReturnType<typeof endpoints.dataQuality>>, ApiError>({
    queryFn: ({ signal }) => endpoints.dataQuality(signal),
    queryKey: ['data-quality'],
    ...STATIC,
  });

export const usePriceCheck = (onSuccess?: (r: CheckResponse) => void) =>
  useMutation<CheckResponse, ApiError, CheckRequest>({ mutationFn: endpoints.check, onSuccess, retry: 0 });
