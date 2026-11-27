import { Request, Response, NextFunction } from 'express';
import * as membershipService from '../services/clubMembership.service.js';

export async function joinClub(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const { id } = req.params;

    await membershipService.joinOpenClub(id, userId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Joined club successfully.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}

export async function listMembers(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const { id } = req.params;

    const members = await membershipService.listClubMembers(id, userId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Club members retrieved.',
      data: members,
    });
  } catch (err) {
    next(err);
  }
}

export async function leaveClub(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const { id } = req.params;

    await membershipService.leaveClub(id, userId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'You have left the club.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}

export async function removeMember(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = req.user!.id;
    const { id, userId: targetUserId } = req.params;

    await membershipService.removeMember(ownerId, id, targetUserId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Member removed from club.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}

export async function transferOwnership(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = req.user!.id;
    const { id } = req.params;
    const { userId: newOwnerId } = req.body;

    await membershipService.transferOwnership(ownerId, id, newOwnerId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Club ownership transferred successfully.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}
