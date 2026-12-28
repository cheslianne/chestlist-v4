/**
 * Internal loopback HTTP client for services/dart-engine (ADR-071).
 * Always authenticates /v1/* calls via ephemeral X-Internal-Token and never logs secrets.
 */
import { genresFromSubjects, type BookSearchResult } from '@chestlist/domain/books';
import type { BookCatalog, BookSource } from './bookSearch.ts';

export interface DartEngineHealth {
  ok: boolean;
  runtime: string;
  service: string;
  version: string;
  hardcoverConfigured: boolean;
}

export interface DartYearSummaryInput {
  year: number;
  totalSpentCentavos?: number;
  totalSavedCentavos?: number;
  days: Array<{
    date: string;
    checkedIn?: boolean;
    checkinWater?: number;
    hydrationCups?: number;
    steps?: number;
    tasksDone?: number;
    habitTicks?: number;
    moods?: string[];
  }>;
  monthlyGoals?: Array<{
    month: number;
    achieved: boolean;
  }>;
}

export interface DartYearSummaryResult {
  year: number;
  daysCheckedIn: number;
  totalTasksDone: number;
  totalHabitTicks: number;
  totalWaterGlasses: number;
  averageWaterPerLoggedDay: number;
  totalSteps: number;
  bestStepDay: string | null;
  bestStepCount: number;
  totalSpentCentavos: number;
  totalSpentFormatted: string;
  totalSavedCentavos: number;
  totalSavedFormatted: string;
  topMoods: Array<{ mood: string; count: number }>;
  monthGoalBoxes: Array<{ month: number; done: number; total: number; ratio: number }>;
}

export interface DartEngineClientOptions {
  baseUrl: string;
  internalSecret: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

interface DartEnvelope<T> {
  data: T | null;
  error: { code: string; message: string } | null;
}

interface DartBookRow {
  key?: string;
  title?: string;
  author?: string | null;
  year?: number | null;
  totalPages?: number | null;
  coverId?: number | null;
  workKey?: string | null;
  hardcoverId?: number | null;
  coverUrl?: string | null;
  genres?: string[];
  isFilipino?: boolean;
}

export class DartEngineClient {
  private readonly baseUrl: string;
  private readonly internalSecret: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: DartEngineClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.internalSecret = options.internalSecret;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 8000;
  }

  async checkHealth(): Promise<DartEngineHealth | null> {
    try {
      const res = await this.fetchImpl(`${this.baseUrl}/health`, {
        method: 'GET',
        signal: AbortSignal.timeout(Math.min(this.timeoutMs, 3000)),
      });
      if (!res.ok) return null;
      const body = (await res.json()) as DartEnvelope<DartEngineHealth>;
      return body.data && body.data.ok ? body.data : null;
    } catch {
      return null;
    }
  }

  async searchBooks(query: string, limit = 10): Promise<BookSearchResult[]> {
    const params = new URLSearchParams({ q: query, limit: String(limit) });
    const res = await this.fetchImpl(`${this.baseUrl}/v1/library/search?${params.toString()}`, {
      method: 'GET',
      headers: this.authHeaders(),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) {
      throw new Error(`Dart engine library search answered ${res.status}`);
    }
    const body = (await res.json()) as DartEnvelope<{ results?: DartBookRow[] }>;
    const rows = body.data?.results ?? [];
    return rows
      .filter((r): r is DartBookRow & { key: string; title: string } =>
        Boolean(r && typeof r.key === 'string' && typeof r.title === 'string')
      )
      .map((r) => ({
        key: r.workKey ?? (r.hardcoverId ? `hardcover:${r.hardcoverId}` : r.key),
        title: r.title,
        author: r.author ?? null,
        year: r.year ?? null,
        totalPages: r.totalPages ?? null,
        coverId: r.coverId ?? null,
        hardcoverId: r.hardcoverId ?? null,
        coverUrl: r.coverUrl ?? null,
        genres: genresFromSubjects(r.genres ?? []),
        ...(r.isFilipino ? { filipino: true } : {}),
      }));
  }

  async describeBook(book: {
    workKey: string | null;
    hardcoverId: number | null;
  }): Promise<{ text: string; source: BookSource } | null> {
    const params = new URLSearchParams();
    if (book.workKey) params.set('workKey', book.workKey);
    if (book.hardcoverId != null) params.set('hardcoverId', String(book.hardcoverId));
    if (!params.toString()) return null;

    const res = await this.fetchImpl(`${this.baseUrl}/v1/library/description?${params.toString()}`, {
      method: 'GET',
      headers: this.authHeaders(),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) {
      throw new Error(`Dart engine description answered ${res.status}`);
    }
    const body = (await res.json()) as DartEnvelope<{
      description?: string | null;
      source?: string | null;
    }>;
    const text = body.data?.description;
    const source = body.data?.source;
    if (!text || (source !== 'Open Library' && source !== 'Hardcover')) {
      return null;
    }
    return { text, source };
  }

  async computeYearSummary(input: DartYearSummaryInput): Promise<DartYearSummaryResult> {
    const res = await this.fetchImpl(`${this.baseUrl}/v1/analytics/year-summary`, {
      method: 'POST',
      headers: {
        ...this.authHeaders(),
        'content-type': 'application/json',
      },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) {
      throw new Error(`Dart engine analytics answered ${res.status}`);
    }
    const body = (await res.json()) as DartEnvelope<DartYearSummaryResult>;
    if (!body.data) {
      throw new Error('Dart engine returned empty analytics payload');
    }
    return body.data;
  }

  private authHeaders(): Record<string, string> {
    return {
      accept: 'application/json',
      'x-internal-token': this.internalSecret,
    };
  }
}

/**
 * Wraps the standard TS BookCatalog with Dart 3 AOT delegation when configured.
 * If the local Dart engine is offline in single-process dev, transparently falls back.
 */
export function createDartBackedBookCatalog(
  dartClient: DartEngineClient | null,
  fallback: BookCatalog
): BookCatalog {
  if (!dartClient) return fallback;
  return {
    async search(query) {
      try {
        return await dartClient.searchBooks(query);
      } catch {
        return fallback.search(query);
      }
    },
    async describe(book) {
      try {
        return await dartClient.describeBook(book);
      } catch {
        return fallback.describe(book);
      }
    },
  };
}
