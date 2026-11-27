export interface DecodedCursor {
  createdAt: Date;
  id: string;
}

/**
 * Encode (createdAt, id) into an opaque Base64 cursor string
 */
export function encodeCursor(createdAt: Date | string, id: string): string {
  const iso = typeof createdAt === 'string' ? createdAt : createdAt.toISOString();
  const raw = JSON.stringify([iso, id]);
  return Buffer.from(raw, 'utf8').toString('base64url');
}

/**
 * Decode an opaque Base64 cursor string into (createdAt, id)
 */
export function decodeCursor(cursor?: string | null): DecodedCursor | null {
  if (!cursor || typeof cursor !== 'string') {
    return null;
  }
  try {
    const json = Buffer.from(cursor, 'base64url').toString('utf8');
    const [iso, id] = JSON.parse(json);
    const date = new Date(iso);
    if (isNaN(date.getTime()) || !id || typeof id !== 'string') {
      return null;
    }
    return { createdAt: date, id };
  } catch {
    return null;
  }
}
