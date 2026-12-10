import type { CheckRequest, CheckResponse } from '@madlan/shared';

import { endpoints } from '@/api/endpoints';
import { queryKeys } from '@/api/queryKeys';

import { useApiMutation, useApiQuery } from './useApi';

// Reference data only changes on redeploy: never refetch within a session.
const STATIC = { gcTime: Infinity, staleTime: Infinity } as const;

export const useAreas = () => useApiQuery(queryKeys.areas, endpoints.areas, STATIC);
export const useQuarters = () => useApiQuery(queryKeys.quarters, endpoints.quarters, STATIC);
export const useParsedText = (text: string) =>
  useApiQuery(queryKeys.parse(text), (signal) => endpoints.parse(text, signal), {
    enabled: !!text,
    retry: 0,
    staleTime: Infinity,
  });
export const useMeta = () => useApiQuery(queryKeys.meta, endpoints.meta, STATIC);
export const useDataQuality = () => useApiQuery(queryKeys.dataQuality, endpoints.dataQuality, STATIC);

export const usePriceCheck = (onSuccess?: (r: CheckResponse) => void) =>
  useApiMutation<CheckResponse, CheckRequest>(endpoints.check, { onSuccess, retry: 0 });
