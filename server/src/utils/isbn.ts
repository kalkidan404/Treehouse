/**
 * Clean, validate and normalize ISBN-10 or ISBN-13
 */
export function normalizeIsbn(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') {
    return null;
  }

  // Strip hyphens, spaces, and punctuation
  const cleaned = raw.replace(/[-\s]/g, '').toUpperCase();

  if (isValidIsbn10(cleaned) || isValidIsbn13(cleaned)) {
    return cleaned;
  }

  return null;
}

export function isValidIsbn10(isbn: string): boolean {
  if (isbn.length !== 10) return false;
  if (!/^\d{9}[\dX]$/.test(isbn)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += parseInt(isbn[i], 10) * (10 - i);
  }

  const lastChar = isbn[9];
  sum += lastChar === 'X' ? 10 : parseInt(lastChar, 10);

  return sum % 11 === 0;
}

export function isValidIsbn13(isbn: string): boolean {
  if (isbn.length !== 13) return false;
  if (!/^\d{13}$/.test(isbn)) return false;

  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = parseInt(isbn[i], 10);
    sum += i % 2 === 0 ? digit : digit * 3;
  }

  const checkDigit = (10 - (sum % 10)) % 10;
  return checkDigit === parseInt(isbn[12], 10);
}
