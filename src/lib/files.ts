import { UserError, type SourceFiles } from './types';

/* Decides which files of a project get read. Works on paths and bytes only; nothing is written to disk or run. */

export const MAX_FILE_CHARS = 200_000;
export const MAX_TOTAL_CHARS = 4_000_000;
export const MAX_FILES = 5_000;

const SKIP_DIRS = new Set(['node_modules', '.git', '.svn', '.hg', 'dist', 'build', 'out', '.next', '.nuxt', '.output', '.svelte-kit', '.turbo', '.cache', 'coverage', 'vendor', 'target', '__pycache__', '.venv', 'venv', '.tox', '.mypy_cache', '.pytest_cache', '.gradle', '.idea', 'Pods', 'DerivedData', '__MACOSX', 'bower_components']);
const LOCKFILES = /^(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|poetry\.lock|uv\.lock|Pipfile\.lock|Gemfile\.lock|composer\.lock|Cargo\.lock|go\.sum|Podfile\.lock|flake\.lock)$/;
const BINARY = /\.(png|jpe?g|gif|webp|avif|ico|bmp|tiff?|psd|pdf|zip|gz|tgz|bz2|7z|rar|jar|war|class|so|dylib|dll|exe|bin|wasm|o|a|pyc|woff2?|ttf|otf|eot|mp[34]|m4a|wav|ogg|webm|mov|avi|sqlite3?|db|parquet|onnx|pt|pkl|npy|DS_Store)$/i;
const GENERATED = /(\.min\.(js|css)|\.map|\.snap)$/i;
const SECRET = /^(\.env(\..+)?|.*\.(pem|key|p12|pfx|jks|keystore)|id_(rsa|dsa|ecdsa|ed25519)|credentials(\.json)?|\.npmrc|\.pypirc|\.netrc|service-account.*\.json)$/i;
const ENV_EXAMPLE = /^\.env\.(example|sample|template|dist)$/i;

/** A clean relative path, or null if the name can't be trusted. */
export function cleanPath(raw: string): string | null {
  const parts = raw.replace(/\\/g, '/').split('/').filter((p) => p && p !== '.');
  if (!parts.length || parts.includes('..') || /[\0-\x1f]/.test(raw)) return null;
  return parts.join('/');
}

/** Why a path is left out, or null to read it. `quiet` ones aren't worth listing for the user. */
export function skipReason(path: string): { reason: string; quiet: boolean } | null {
  const parts = path.split('/');
  const name = parts[parts.length - 1];
  if (parts.slice(0, -1).some((p) => SKIP_DIRS.has(p))) return { reason: 'Dependency or build output', quiet: true };
  if (SECRET.test(name) && !ENV_EXAMPLE.test(name)) return { reason: 'May hold secrets', quiet: false };
  if (LOCKFILES.test(name) || GENERATED.test(name)) return { reason: 'Generated', quiet: true };
  if (BINARY.test(name)) return { reason: 'Not text', quiet: true };
  return null;
}

/** Zips usually wrap everything in one folder. Drop it so paths match the repository. */
export function rootLength(paths: string[]): number {
  const first = paths[0]?.split('/')[0];
  return first && paths.every((p) => p.startsWith(`${first}/`)) ? first.length + 1 : 0;
}

export function collectFiles(entries: [path: string, bytes: Uint8Array][], alreadySkipped: { path: string; reason: string }[] = [], root = 0) {
  const skipped = [...alreadySkipped];
  const files: SourceFiles = {};
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let total = 0;
  for (const [full, bytes] of entries) {
    const path = full.slice(root);
    let text: string;
    try {
      text = decoder.decode(bytes);
    } catch {
      continue;
    }
    if (text.includes('\0') || !text.trim()) continue;
    if (text.length > MAX_FILE_CHARS) {
      skipped.push({ path: full, reason: 'Too long to read in one go' });
      continue;
    }
    files[path] = text;
    total += text.length;
  }
  const read = Object.keys(files).length;
  if (!read) throw new UserError('We found no source code in there. Check that you picked the project folder.');
  if (read > MAX_FILES || total > MAX_TOTAL_CHARS)
    throw new UserError('This project is too large to review in one go. Zip one part of it, such as a single app or service, and review that.', 413);
  return { files, skipped: skipped.map((s) => ({ ...s, path: s.path.slice(root) })) };
}
