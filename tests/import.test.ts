import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { cleanPath, skipReason } from '@/lib/files';
import { parseRepo } from '@/lib/github';
import { readZip } from '@/lib/zip';

const zip = (files: Record<string, string>) => zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));

describe('zip', () => {
  it('drops the wrapping folder and keeps source', () => {
    const { files } = readZip(zip({ 'shop-main/src/a.ts': 'a', 'shop-main/README.md': 'hi' }));
    expect(Object.keys(files).sort()).toEqual(['README.md', 'src/a.ts']);
  });
  it('drops the folder even when macOS adds its own', () => expect(Object.keys(readZip(zip({ 'shop/a.ts': 'a', '__MACOSX/shop/._a.ts': 'x' })).files)).toEqual(['a.ts']));
  it('keeps secrets out and says so', () => {
    const { files, skipped } = readZip(zip({ 'a.ts': 'a', '.env': 'KEY=1', '.env.production': 'KEY=1', '.env.example': 'KEY=', 'certs/site.pem': 'x' }));
    expect(Object.keys(files).sort()).toEqual(['.env.example', 'a.ts']);
    expect(skipped.map((s) => s.path).sort()).toEqual(['.env', '.env.production', 'certs/site.pem']);
  });
  it('ignores dependencies, lockfiles and binaries', () => {
    const { files } = readZip(zip({ 'a.ts': 'a', 'node_modules/x/i.js': 'x', 'web/dist/i.js': 'x', 'package-lock.json': '{}', 'logo.png': 'x', 'odd.txt': 'a\0b' }));
    expect(Object.keys(files)).toEqual(['a.ts']);
  });
  it('refuses paths that climb out', () => expect(Object.keys(readZip(zip({ 'a.ts': 'a', '../evil.ts': 'x' })).files)).toEqual(['a.ts']));
  it('reports a file that is too long instead of cutting it', () => expect(readZip(zip({ 'a.ts': 'a', 'big.ts': 'x'.repeat(200_001) })).skipped).toEqual([{ path: 'big.ts', reason: 'Too long to read in one go' }]));
  it('refuses a project that is too large', () => expect(() => readZip(zip(Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`f${i}.ts`, 'x'.repeat(199_000)]))))).toThrow('too large'));
  it('explains an empty or broken zip', () => {
    expect(() => readZip(zip({ 'logo.png': 'x' }))).toThrow('no source code');
    expect(() => readZip(strToU8('not a zip'))).toThrow('couldn’t read this zip');
  });
});

describe('paths', () => {
  it('cleans them', () => {
    expect(cleanPath('./a//b.ts')).toBe('a/b.ts');
    expect(cleanPath('a\\b.ts')).toBe('a/b.ts');
    expect(cleanPath('a/../b')).toBeNull();
  });
  it('reads a file that only shares a skipped folder’s name', () => expect(skipReason('src/build')).toBeNull());
});

describe('repository names', () => {
  it.each(['fernway/store', 'https://github.com/fernway/store', 'github.com/fernway/store.git', 'git@github.com:fernway/store.git', 'https://github.com/fernway/store/tree/main'])('%s', (s) => expect(parseRepo(s)).toEqual({ owner: 'fernway', repo: 'store' }));
  it.each(['store', '', 'https://evil.com/fernway/store', '../..', 'a/..', 'a b/c'])('refuses "%s"', (s) => expect(() => parseRepo(s)).toThrow());
});
