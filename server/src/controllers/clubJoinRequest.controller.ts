import { Request, Response, NextFunction } from 'express';
import * as joinService from '../services/clubJoinRequest.service.js';

export async function createJoinRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const requesterId = req.user!.id;
    const { id: clubId } = req.params;

    const request = await joinService.createJoinRequest(clubId, requesterId);

    res.status(201).json({
      statusCode: 201,
      success: true,
      message: 'Join request sent to the club owner.',
      data: request,
    });
  } catch (err) {
    next(err);
  }
}

export async function listMyJoinRequests(req: Request, res: Response, next: NextFunction) {
  try {
    const requesterId = req.user!.id;
    const requests = await joinService.listMyJoinRequests(requesterId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Your join requests retrieved.',
      data: requests,
    });
  } catch (err) {
    next(err);
  }
}

export async function cancelJoinRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const requesterId = req.user!.id;
    const { id } = req.params;

    await joinService.cancelJoinRequest(id, requesterId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Join request cancelled.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}

export async function listClubJoinRequests(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = req.user!.id;
    const { id: clubId } = req.params;

    const requests = await joinService.listClubJoinRequests(ownerId, clubId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Pending join requests retrieved.',
      data: requests,
    });
  } catch (err) {
    next(err);
  }
}

export async function approveJoinRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = req.user!.id;
    const { id } = req.params;

    const result = await joinService.approveJoinRequest(id, ownerId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Join request approved. Member added to the club.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function rejectJoinRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = req.user!.id;
    const { id } = req.params;

    await joinService.rejectJoinRequest(id, ownerId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Join request declined.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}
