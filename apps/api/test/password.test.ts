import { scrypt } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { hashPassword, verifyPassword } from '../src/auth/password.ts';

vi.mock('node:crypto', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:crypto')>()),
  scrypt: vi.fn(),
}));

it('rejects unsupported and incomplete hashes without deriving a key', async () => {
  for (const stored of ['unknown$1$2$3$salt$key', 'scrypt$1$2$3$$key', 'scrypt$1$2$3$salt']) {
    expect(await verifyPassword('password', stored)).toBe(false);
  }
  expect(scrypt).not.toHaveBeenCalled();
});

it('propagates a key derivation failure instead of returning a hash', async () => {
  const error = new Error('key derivation failed');
  vi.mocked(scrypt).mockImplementationOnce((_password, _salt, _length, _options, callback) => {
    callback(error, Buffer.alloc(0));
  });
  await expect(hashPassword('password')).rejects.toBe(error);
});
