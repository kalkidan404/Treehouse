import { z } from 'zod';
import { ReportReason, ReportTargetType } from '@prisma/client';

export const createReportSchema = z.object({
  targetType: z.nativeEnum(ReportTargetType),
  targetId: z.string().uuid(),
  reason: z.nativeEnum(ReportReason),
  details: z.string().max(500).nullable().optional(),
});

export const blockUserSchema = z.object({
  userId: z.string().uuid(),
});

export const blockUserIdParamSchema = z.object({
  userId: z.string().uuid(),
});
