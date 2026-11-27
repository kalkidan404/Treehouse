import { z } from 'zod';
import { ReportStatus } from '@prisma/client';

export const listAdminReportsQuerySchema = z.object({
  status: z.nativeEnum(ReportStatus).optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(50).default(24),
});

export const resolveReportSchema = z.object({
  action: z.enum(['DISMISS', 'HIDE_LISTING', 'SUSPEND_USER', 'NONE']),
  note: z.string().max(500).optional(),
});

export const reportIdParamSchema = z.object({
  id: z.string().uuid(),
});

export const adminTargetIdParamSchema = z.object({
  id: z.string().uuid(),
});
