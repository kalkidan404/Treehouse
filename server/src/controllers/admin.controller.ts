import type { Request, Response, NextFunction } from 'express';
import * as adminService from '../services/admin.service.js';
import { listAdminReportsQuerySchema, resolveReportSchema, reportIdParamSchema, adminTargetIdParamSchema } from '../schemas/admin.schema.js';
import type { ReportStatus } from '@prisma/client';

export async function listReports(req: Request, res: Response, next: NextFunction) {
  try {
    const { status, cursor, limit } = listAdminReportsQuerySchema.parse(req.query);
    const result = await adminService.listReports(status as ReportStatus | undefined, cursor, limit);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Reports retrieved.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function resolveReport(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = reportIdParamSchema.parse(req.params);
    const { action, note } = resolveReportSchema.parse(req.body);
    const adminId = req.user!.id;

    await adminService.resolveReport(id, adminId, action, note);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Report resolved.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}

export async function hideListing(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = adminTargetIdParamSchema.parse(req.params);
    await adminService.hideListing(id);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Listing hidden.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}

export async function unhideListing(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = adminTargetIdParamSchema.parse(req.params);
    await adminService.unhideListing(id);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Listing unhidden.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}

export async function suspendUser(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = adminTargetIdParamSchema.parse(req.params);
    await adminService.suspendUser(id);

    res.json({
      statusCode: 200,
      success: true,
      message: 'User suspended.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}

export async function unsuspendUser(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = adminTargetIdParamSchema.parse(req.params);
    await adminService.unsuspendUser(id);

    res.json({
      statusCode: 200,
      success: true,
      message: 'User unsuspended.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}
