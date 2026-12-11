import { chat } from '@tanstack/ai';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LlmCacheRepository } from './llm-cache.repository';
import { LlmService } from './llm.service';

vi.mock('@tanstack/ai', () => ({ chat: vi.fn() }));
const model = vi.mocked(chat) as unknown as ReturnType<typeof vi.fn>;

const emptyCache = { find: async () => null, save: async () => {} } as any;

function service() {
  process.env.LLM_PROVIDER = 'openrouter';
  process.env.LLM_API_KEY = 'test';
  return new LlmService(emptyCache);
}

describe('LlmService failure handling', () => {
  afterEach(() => {
    model.mockReset();
    delete process.env.LLM_PROVIDER;
    delete process.env.LLM_API_KEY;
    delete process.env.LLM_MODEL;
    delete process.env.LLM_TIMEOUT_MS;
  });

  it('treats a cached row that is not text as a miss', async () => {
    const rowWith = (value: unknown) => new LlmCacheRepository({ query: async () => ({ rows: [{ value }] }) } as any);
    expect(await rowWith({ city: 'חולון' }).find('k')).toBeNull();
    expect(await rowWith('hi').find('k')).toBe('hi');
  });

  it('refuses to start with a timeout that is not a positive number of ms', () => {
    for (const bad of ['8s', '0', '-1']) {
      process.env.LLM_TIMEOUT_MS = bad;
      expect(() => service(), bad).toThrow(/LLM_TIMEOUT_MS/);
    }
    process.env.LLM_TIMEOUT_MS = '5000';
    expect(() => service()).not.toThrow();
  });

  it('returns null (never throws) on errors and opens the circuit after 3 failures', async () => {
    model.mockRejectedValue(new Error('boom'));
    const llm = service();
    for (let i = 0; i < 3; i++) expect(await llm.complete('k', 's', `u${i}`, 10)).toBeNull();
    expect(await llm.complete('k', 's', 'u4', 10)).toBeNull();
    expect(model).toHaveBeenCalledTimes(3); // 4th call short-circuited
  });

  it('serves a repeat prompt from cache without calling the model', async () => {
    model.mockResolvedValue({ text: 'hi' });
    const llm = service();
    expect(await llm.complete('k', 's', 'same', 10)).toBe('hi');
    expect(await llm.complete('k', 's', 'same', 10)).toBe('hi');
    expect(model).toHaveBeenCalledTimes(1);
  });

  it('ignores spacing differences in the cache key', async () => {
    model.mockResolvedValue({ text: 'hi' });
    const llm = service();
    await llm.complete('k', 's', 'four rooms', 10);
    await llm.complete('k', 's', '  four \n  rooms ', 10);
    expect(model).toHaveBeenCalledTimes(1);
  });

  it('does not cache an empty reply', async () => {
    model.mockResolvedValueOnce({ text: '' }).mockResolvedValue({ text: 'hi' });
    const llm = service();
    expect(await llm.complete('k', 's', 'same', 10)).toBeNull();
    expect(await llm.complete('k', 's', 'same', 10)).toBe('hi');
  });

  it('does not cache a rejected reply, and replaces a rejected one already stored', async () => {
    model.mockResolvedValueOnce({ text: 'bad' }).mockResolvedValue({ text: 'good' });
    const llm = service();
    const accept = (r: string) => r === 'good';
    expect(await llm.complete('k', 's', 'same', 10, accept)).toBe('bad'); // caller still sees it
    expect(await llm.complete('k', 's', 'same', 10, accept)).toBe('good');
    expect(await llm.complete('k', 's', 'same', 10, accept)).toBe('good');
    expect(model).toHaveBeenCalledTimes(2);

    process.env.LLM_PROVIDER = 'openrouter';
    const stored = new LlmService({ find: async () => 'bad', save: async () => {} } as any);
    expect(await stored.complete('k', 's', 'same', 10, accept)).toBe('good');
  });

  it('passes the model list as fallbacks', async () => {
    process.env.LLM_MODEL = 'a/one, b/two';
    model.mockResolvedValue({ text: 'hi' });
    await service().complete('k', 's', 'u', 10);
    expect(model.mock.calls[0][0].modelOptions).toEqual({
      maxCompletionTokens: 10,
      models: ['a/one', 'b/two'],
      temperature: 0,
    });
    expect(model.mock.calls[0][0].reasoning).toBe('off');
  });

  it('is disabled without a provider key', async () => {
    expect(await new LlmService(emptyCache).complete('k', 's', 'u', 10)).toBeNull();
  });

  it('rejects an unknown provider at startup', () => {
    process.env.LLM_PROVIDER = 'anthropic';
    expect(() => new LlmService(emptyCache)).toThrow('LLM_PROVIDER');
  });
});
