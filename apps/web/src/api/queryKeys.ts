/** One place for cache keys, so invalidation and prefetching never drift from the hooks. */
export const queryKeys = {
  areas: ['areas'] as const,
  dataQuality: ['data-quality'] as const,
  meta: ['meta'] as const,
  parse: (text: string) => ['parse', text] as const,
  quarters: ['quarters'] as const,
};
