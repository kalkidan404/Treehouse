import { describe, expect, it } from 'vitest';
import { ClubVisibility, MembershipPolicy, ReportReason, ReportTargetType } from '@prisma/client';
import { createClubSchema } from '../src/schemas/club.schema.js';
import { createReportSchema } from '../src/schemas/safety.schema.js';
import { addCollectionItemSchema } from '../src/schemas/collection.schema.js';

describe('T-132 input validation and abuse bounds', () => {
  it('rejects private clubs with OPEN membership policy', () => {
    const res = createClubSchema.safeParse({
      name: 'Secret Club',
      description: 'Private group',
      visibility: ClubVisibility.PRIVATE,
      membershipPolicy: MembershipPolicy.OPEN,
    });
    expect(res.success).toBe(false);
  });

  it('rejects over-length club descriptions and >5 genre interests', () => {
    const res = createClubSchema.safeParse({
      name: 'Valid Club',
      description: 'a'.repeat(1001),
      visibility: ClubVisibility.PUBLIC,
      membershipPolicy: MembershipPolicy.APPROVAL_REQUIRED,
      genreIds: [1, 2, 3, 4, 5, 6],
    });
    expect(res.success).toBe(false);
  });

  it('rejects malformed report targets and over-length report details', () => {
    const res = createReportSchema.safeParse({
      targetType: ReportTargetType.LISTING,
      targetId: 'not-a-uuid',
      reason: ReportReason.SPAM,
      details: 'x'.repeat(501),
    });
    expect(res.success).toBe(false);
  });

  it('rejects empty or over-length collection items', () => {
    expect(addCollectionItemSchema.safeParse({ title: '', author: 'Author' }).success).toBe(false);
    expect(
      addCollectionItemSchema.safeParse({ title: 'Book', author: 'a'.repeat(201) }).success
    ).toBe(false);
  });
});
