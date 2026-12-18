import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDb } from '../src/client.ts';
import { databaseUrl, openRouterKey } from '../src/env.ts';

// No socket, even for the reset command: Drizzle can only send SQL to this recorder.
const { connect, end, unsafe } = vi.hoisted(() => {
  const end = vi.fn();
  const unsafe = vi.fn();
  const connect = vi.fn((_url: string, options: { onnotice?: (message: string) => void }) => {
    options.onnotice?.('schema already exists');
    return { options: { parsers: {}, serializers: {} }, unsafe, end };
  });
  return { connect, end, unsafe };
});
vi.mock('postgres', () => ({ default: connect }));
vi.mock('drizzle-orm/postgres-js/migrator', () => ({ migrate: vi.fn() }));

const url = 'postgres://mock.invalid/library_test';
beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv('DATABASE_URL', url);
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('environment and client', () => {
  it('requires a database URL from the shell rather than silently choosing a database', () => {
    vi.stubEnv('DATABASE_URL', undefined);
    expect(databaseUrl).toThrow(/DATABASE_URL is not set.*devenv shell/);
    expect(() => createDb()).toThrow('DATABASE_URL is not set');
    expect(connect).not.toHaveBeenCalled();
  });

  it('uses the environment by default and accepts an explicit connection instead', () => {
    const { db } = createDb();
    expect(db.query.books).toBeDefined();
    expect(connect).toHaveBeenCalledWith(url, { max: 10 });
    const explicit = 'postgres://mock.invalid/other';
    createDb(explicit);
    expect(connect).toHaveBeenLastCalledWith(explicit, { max: 10 });
  });

  it('reports a missing OpenRouter key and reads it when provided', () => {
    vi.stubEnv('OR_API_KEY', undefined);
    expect(openRouterKey).toThrow(/OR_API_KEY is not set.*gitignored .env/);
    vi.stubEnv('OR_API_KEY', 'stub-key');
    expect(openRouterKey()).toBe('stub-key');
  });
});

describe('reset', () => {
  it('refuses a non-test database even with a misleading query string', async () => {
    vi.stubEnv('DATABASE_URL', 'postgres://mock.invalid/library?name=library_test');
    await expect(import('../src/reset.ts')).rejects.toThrow(
      'Refusing to reset library: only *_test databases are reset.',
    );
    expect(connect).not.toHaveBeenCalled();
    expect(unsafe).not.toHaveBeenCalled();
  });

  it('targets only learner data and keeps shared content', async () => {
    await import('../src/reset.ts');
    expect(connect).toHaveBeenCalledWith(url, expect.anything());
    expect(unsafe).toHaveBeenCalledOnce();
    const sql: string = unsafe.mock.calls[0]?.[0];
    expect(sql).toMatch(/^TRUNCATE /);
    expect(sql.slice('TRUNCATE '.length).split(', ').sort()).toEqual([
      'analyses',
      'analysis_notes',
      'analysis_ops',
      'reading_positions',
      'sessions',
      'user_terms',
      'users',
      'vocab_isms',
      'vocab_occurrences',
      'vocab_particles',
      'vocab_verbs',
    ]);
    expect(end).toHaveBeenCalledOnce();
    expect(console.log).toHaveBeenCalledWith('reset library_test');
  });
});

describe('deployment migrations', () => {
  it('uses the package migrations on a single connection and silences server notices', async () => {
    await import('../src/migrate.ts');
    expect(connect).toHaveBeenCalledWith(
      url,
      expect.objectContaining({ max: 1, onnotice: expect.any(Function) }),
    );
    expect(migrate).toHaveBeenCalledWith(expect.anything(), {
      migrationsFolder: fileURLToPath(new URL('../migrations', import.meta.url)),
    });
    expect(console.log).toHaveBeenCalledExactlyOnceWith('migrations applied');
    expect(end).toHaveBeenCalledOnce();
  });

  it('closes the connection without claiming success on failure', async () => {
    vi.mocked(migrate).mockRejectedValueOnce(new Error('failed migration'));
    await expect(import('../src/migrate.ts')).rejects.toThrow('failed migration');
    expect(end).toHaveBeenCalledOnce();
    expect(console.log).not.toHaveBeenCalled();
  });
});
