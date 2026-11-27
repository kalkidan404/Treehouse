import { Request, Response, NextFunction } from 'express';
import * as reportService from '../services/report.service.js';
import * as blockService from '../services/block.service.js';

export async function submitReport(req: Request, res: Response, next: NextFunction) {
  try {
    const reporterId = req.user!.id;
    const result = await reportService.createReport(reporterId, req.body);

    res.status(201).json({
      statusCode: 201,
      success: true,
      message: 'Report submitted. Our moderation team will review it.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function listBlocks(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const blocks = await blockService.listBlockedUsers(userId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Blocked users retrieved.',
      data: blocks,
    });
  } catch (err) {
    next(err);
  }
}

export async function blockUser(req: Request, res: Response, next: NextFunction) {
  try {
    const blockerId = req.user!.id;
    const { userId: blockedId } = req.body;

    await blockService.blockUser(blockerId, blockedId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'User blocked.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}

export async function unblockUser(req: Request, res: Response, next: NextFunction) {
  try {
    const blockerId = req.user!.id;
    const { userId: blockedId } = req.params;

    await blockService.unblockUser(blockerId, blockedId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'User unblocked.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}
