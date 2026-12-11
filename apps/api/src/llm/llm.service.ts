import { createHash, randomUUID } from 'node:crypto';

import type { createOpenRouterText } from '@tanstack/ai-openrouter' with { 'resolution-mode': 'import' };

import { Injectable, Logger } from '@nestjs/common';

import { LlmCacheRepository } from './llm-cache.repository';

// First is primary, the rest are OpenRouter fallbacks (it accepts at most 3).
const DEFAULT_MODELS = 'google/gemma-4-26b-a4b-it:free,nvidia/nemotron-3.5-lightning:free,openrouter/free';
type Model = Parameters<typeof createOpenRouterText>[0];
const BREAKER_FAILURES = 3;
const BREAKER_OPEN_MS = 60_000;
const MEMO_MAX = 2000;
const CACHE_DAYS = 30;
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * The only door to the model. Every call is cached, time-boxed and behind a circuit breaker.
 * Returns null instead of throwing: callers always have a deterministic fallback.
 */
@Injectable()
export class LlmService {
  readonly usage = { cacheHits: 0, calls: 0, failures: 0, inputTokens: 0, outputTokens: 0 };
  get enabled() {
    return this.provider !== 'null' && !!process.env.LLM_API_KEY;
  }
  private failures = 0;
  private readonly log = new Logger('LLM');
  private readonly memo = new Map<string, string>();
  private readonly models = (process.env.LLM_MODEL || DEFAULT_MODELS)
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean) as Model[];
  private openUntil = 0;

  private readonly provider = process.env.LLM_PROVIDER || 'null';
  private readonly timeoutMs = Number(process.env.LLM_TIMEOUT_MS || 8000);

  constructor(private readonly cache: LlmCacheRepository) {
    if (!['null', 'openrouter'].includes(this.provider))
      throw new Error(`LLM_PROVIDER must be null or openrouter, got "${this.provider}"`);
    if (!(this.timeoutMs > 0))
      throw new Error(`LLM_TIMEOUT_MS must be a positive number of ms, got "${process.env.LLM_TIMEOUT_MS}"`);
  }

  async complete(
    kind: string,
    system: string,
    user: string,
    maxTokens: number,
    accept: (reply: string) => boolean = () => true,
  ): Promise<null | string> {
    const apiKey = process.env.LLM_API_KEY;
    if (this.provider === 'null' || !apiKey || Date.now() < this.openUntil) return null;
    // Spacing does not change the meaning, so it must not cost another call.
    const text = user.replace(/\s+/g, ' ').trim();
    const key = createHash('sha256').update(`${this.models}\n${kind}\n${system}\n${text}`).digest('hex');

    const hit =
      this.memo.get(key) ??
      (await this.cache.find(key).catch((e) => {
        this.log.warn(`cache read failed: ${errMsg(e)}`);
        return null;
      }));
    // Rows written before replies were checked may hold rejected text: treat those as a miss.
    if (hit != null && accept(hit)) {
      this.usage.cacheHits++;
      this.remember(key, hit);
      return hit;
    }

    try {
      this.usage.calls++;
      const reply = await this.call(apiKey, system, user, maxTokens);
      this.failures = 0;
      // shortcut: a rejected reply is asked for again next time; add a short negative cache if that burns quota.
      if (accept(reply)) {
        this.remember(key, reply);
        this.cache.save(key, reply).catch((e) => this.log.warn(`cache write failed: ${errMsg(e)}`));
      }
      return reply;
    } catch (e) {
      this.usage.failures++;
      if (++this.failures >= BREAKER_FAILURES) {
        this.openUntil = Date.now() + BREAKER_OPEN_MS;
        this.log.warn(`circuit open for ${BREAKER_OPEN_MS / 1000}s`);
      }
      this.log.warn(`${kind} failed: ${errMsg(e)}`);
      return null;
    }
  }

  // shortcut: expiry runs only at startup; schedule it if the process starts living for months.
  async onModuleInit() {
    await this.cache.deleteOlderThan(CACHE_DAYS).catch((e) => this.log.warn(`cache cleanup failed: ${errMsg(e)}`));
  }

  private async call(apiKey: string, system: string, user: string, maxTokens: number): Promise<string> {
    // TanStack AI exports ESM only, so require() cannot load it.
    const [{ chat }, { createOpenRouterText }] = await Promise.all([
      import('@tanstack/ai'),
      import('@tanstack/ai-openrouter'),
    ]);
    const abortController = new AbortController();
    const timer = setTimeout(() => abortController.abort(), this.timeoutMs);
    try {
      const { text } = await chat({
        abortController,
        adapter: createOpenRouterText(this.models[0], apiKey),
        messages: [{ content: user, role: 'user' }],
        middleware: [
          {
            name: 'usage',
            onUsage: (_ctx, u) => {
              this.usage.inputTokens += u.promptTokens;
              this.usage.outputTokens += u.completionTokens;
            },
          },
        ],
        modelOptions: { maxCompletionTokens: maxTokens, models: this.models, temperature: 0 },
        reasoning: 'off', // otherwise free models spend the whole token budget thinking and reply with nothing
        stream: false,
        systemPrompts: [system],
        threadId: randomUUID(), // required by chat(); each call is its own one-turn thread
      });
      // An aborted run can resolve with partial text; neither that nor a blank reply may be cached.
      if (abortController.signal.aborted) throw new Error(`timeout of ${this.timeoutMs}ms exceeded`);
      if (!text.trim()) throw new Error('empty reply');
      return text;
    } finally {
      clearTimeout(timer);
    }
  }

  private remember(key: string, value: string) {
    if (this.memo.has(key)) {
      this.memo.delete(key); // refresh insertion order (LRU)
    } else if (this.memo.size >= MEMO_MAX) {
      const oldest = this.memo.keys().next().value;
      if (oldest !== undefined) this.memo.delete(oldest);
    }
    this.memo.set(key, value);
  }
}
