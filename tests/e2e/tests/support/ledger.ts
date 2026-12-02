import type { APIRequestContext, BrowserContext, Response, TestInfo } from '@playwright/test';
import { csrfHeaders } from './csrf';

type Kind =
  | 'account'
  | 'category'
  | 'goal'
  | 'instrument'
  | 'transaction'
  | 'transfer'
  | 'portfolio-operation';

const ID = '[^/]+';
const CREATIONS: ReadonlyArray<[RegExp, Kind]> = [
  [/^\/api\/v1\/accounts$/, 'account'],
  [/^\/api\/v1\/categories$/, 'category'],
  [/^\/api\/v1\/goals$/, 'goal'],
  [/^\/api\/v1\/instruments$/, 'instrument'],
  [new RegExp(`^/api/v1/transactions(/${ID}/(duplicate|refunds))?$`), 'transaction'],
  [/^\/api\/v1\/transfers$/, 'transfer'],
  [new RegExp(`^/api/v1/accounts/${ID}/portfolio-operations$`), 'portfolio-operation'],
];

interface Entity {
  version: number;
  voidedAt?: string | null;
  archivedAt?: string | null;
  state?: string;
  status?: unknown;
}

/**
 * The rows one test created, kept by identifier so that nothing it did not create is ever touched.
 * Annotations carry a kind and a status only: never a label, an amount or a token.
 */
export class Ledger {
  private readonly created = new Map<string, { kind: Kind; id: string }>();
  private readonly pending: Promise<void>[] = [];

  track(context: BrowserContext): void {
    context.on('response', (response) => {
      this.pending.push(this.capture(response));
    });
  }

  /** Waits for the bodies still being read, which must happen before their context closes. */
  async settle(): Promise<void> {
    await Promise.all(this.pending);
  }

  record(url: string, body: unknown): void {
    const path = new URL(url, 'https://localhost').pathname;
    const kind = CREATIONS.find(([pattern]) => pattern.test(path))?.[1];
    const id = (body as { id?: unknown } | null)?.id;
    // A replayed creation answers with the same id and keeps its first position.
    if (kind && typeof id === 'string') this.created.set(`${kind} ${id}`, { kind, id });
  }

  private async capture(response: Response): Promise<void> {
    if (response.request().method() !== 'POST' || !response.ok()) return;
    // A body that is not JSON, or already discarded, names nothing to clean up.
    const body: unknown = await response.json().catch(() => null);
    this.record(response.url(), body);
  }

  /** Removes the rows in reverse creation order: movements leave before their account. */
  async clean(request: APIRequestContext, annotations: TestInfo['annotations']): Promise<void> {
    await this.settle();
    const entries = [...this.created.values()].reverse();
    entries.sort((a, b) => Number(a.kind === 'account') - Number(b.kind === 'account'));
    for (const { kind, id } of entries) {
      const status = await remove(request, kind, id).catch(() => 'error');
      if (status !== null) {
        annotations.push({ type: 'cleanup-failed', description: `${kind} ${status}` });
      }
    }
    this.created.clear();
  }
}

const PATHS: Record<Kind, string> = {
  account: 'accounts',
  category: 'categories',
  goal: 'goals',
  instrument: 'instruments',
  transaction: 'transactions',
  transfer: 'transfers',
  'portfolio-operation': 'portfolio-operations',
};

/** Null once the row is gone or already retired, else the status that refused it. */
async function remove(request: APIRequestContext, kind: Kind, id: string): Promise<number | null> {
  const path = `/api/v1/${PATHS[kind]}/${encodeURIComponent(id)}`;
  const entity = kind === 'category' ? await category(request, id) : await read(request, path);
  if (typeof entity === 'number') return entity === 404 ? null : entity;
  if (retired(kind, entity)) return null;

  const headers = await csrfHeaders(request);
  const { version } = entity;
  const response =
    kind === 'goal'
      ? await request.delete(path, { headers: { ...headers, 'If-Match': String(version) } })
      : await request.post(`${path}/${ACTIONS[kind]}`, {
          headers,
          data: kind === 'portfolio-operation' ? { version, reason: 'e2e cleanup' } : { version },
        });
  return response.ok() || response.status() === 404 ? null : response.status();
}

const ACTIONS: Record<Exclude<Kind, 'goal'>, string> = {
  account: 'archive',
  category: 'archive',
  instrument: 'deactivate',
  transaction: 'void',
  transfer: 'void',
  'portfolio-operation': 'void',
};

function retired(kind: Kind, entity: Entity): boolean {
  if (kind === 'instrument') return entity.status === 'INACTIVE';
  if (kind === 'portfolio-operation') return entity.state === 'VOIDED';
  return Boolean(entity.voidedAt ?? entity.archivedAt);
}

async function read(request: APIRequestContext, path: string): Promise<Entity | number> {
  const response = await request.get(path);
  return response.ok() ? ((await response.json()) as Entity) : response.status();
}

/** Categories have no read endpoint: the version comes from the list. */
async function category(request: APIRequestContext, id: string): Promise<Entity | number> {
  for (let page = 1; ; page++) {
    const response = await request.get(
      `/api/v1/categories?includeArchived=true&pageSize=100&page=${page}`,
    );
    if (!response.ok()) return response.status();
    const body = (await response.json()) as { items: (Entity & { id: string })[]; total: number };
    const found = body.items.find((item) => item.id === id);
    if (found) return found;
    if (body.items.length === 0 || page * 100 >= body.total) return 404;
  }
}

let current: Ledger | null = null;

/** The ledger of the running test; null in hooks, which create nothing. One worker, one test. */
export const activeLedger = (): Ledger | null => current;

export function setActiveLedger(ledger: Ledger | null): void {
  current = ledger;
}
