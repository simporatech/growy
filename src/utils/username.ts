const STANDARD_USERNAME_REGEX = /^[a-z0-9._-]{3,24}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeUsername(raw: string): string {
  const clean = raw.trim().toLowerCase();
  if (clean.startsWith('@') && !clean.slice(1).includes('@')) {
    return clean.slice(1);
  }
  return clean;
}

export function isValidStandardUsername(raw: string): boolean {
  const norm = normalizeUsername(raw);
  return STANDARD_USERNAME_REGEX.test(norm);
}

export function isValidLoginIdentifier(raw: string): boolean {
  const norm = normalizeUsername(raw);
  return STANDARD_USERNAME_REGEX.test(norm) || EMAIL_REGEX.test(norm);
}

export function isValidEmailFormat(raw: string): boolean {
  return EMAIL_REGEX.test(raw.trim().toLowerCase());
}

