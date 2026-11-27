import { z } from 'zod';
import { ClubVisibility, MembershipPolicy } from '@prisma/client';

export const createClubSchema = z
  .object({
    name: z.string().min(3, 'Club name must be at least 3 characters').max(80, 'Club name must be at most 80 characters').trim(),
    description: z.string().min(1, 'Description is required').max(1000, 'Description must be at most 1000 characters').trim(),
    visibility: z.nativeEnum(ClubVisibility),
    membershipPolicy: z.nativeEnum(MembershipPolicy).nullable().optional(),
    genreIds: z.array(z.number().int()).max(5, 'Maximum of 5 reading interests').optional(),
  })
  .refine(
    (data) => {
      if (data.visibility === ClubVisibility.PUBLIC) {
        return data.membershipPolicy !== null;
      }
      return data.membershipPolicy === null || data.membershipPolicy === undefined;
    },
    {
      message: 'Public clubs require a membership policy (OPEN or APPROVAL_REQUIRED); private clubs must have no policy.',
      path: ['membershipPolicy'],
    }
  );

export const updateClubSchema = z
  .object({
    name: z.string().min(3).max(80).trim().optional(),
    description: z.string().min(1).max(1000).trim().optional(),
    visibility: z.nativeEnum(ClubVisibility).optional(),
    membershipPolicy: z.nativeEnum(MembershipPolicy).nullable().optional(),
    genreIds: z.array(z.number().int()).max(5).optional(),
  })
  .refine(
    (data) => {
      if (data.visibility === ClubVisibility.PRIVATE && data.membershipPolicy !== null && data.membershipPolicy !== undefined) {
        return false;
      }
      return true;
    },
    {
      message: 'Private clubs cannot have a membership policy.',
      path: ['membershipPolicy'],
    }
  );

export const clubIdParamSchema = z.object({
  id: z.string().uuid(),
});

export const clubMemberParamSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
});

export const transferOwnershipSchema = z.object({
  userId: z.string().uuid(),
});

export const listClubsQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  genre: z.string().trim().max(80).optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(50).default(24),
});
