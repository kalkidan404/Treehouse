import { Request, Response, NextFunction } from 'express';
import * as friendshipService from '../services/friendship.service.js';

export async function sendFriendRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const senderId = req.user!.id;
    const { recipientId } = req.body;

    const result = await friendshipService.sendFriendRequest(senderId, recipientId);

    res.status(result.outcome === 'FRIENDS' ? 200 : 201).json({
      statusCode: result.outcome === 'FRIENDS' ? 200 : 201,
      success: true,
      message:
        result.outcome === 'FRIENDS'
          ? 'You are now friends! You can now send private messages.'
          : 'Friend request sent.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function listFriendRequests(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const { direction, status } = req.query as any;

    const requests = await friendshipService.listFriendRequests(userId, direction, status);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Friend requests retrieved.',
      data: requests,
    });
  } catch (err) {
    next(err);
  }
}

export async function acceptFriendRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const recipientId = req.user!.id;
    const { id } = req.params;

    const result = await friendshipService.acceptFriendRequest(id, recipientId);

    res.json({
      statusCode: 200,
      success: true,
      message: "Friend request accepted. You're now friends!",
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function rejectFriendRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const recipientId = req.user!.id;
    const { id } = req.params;

    const request = await friendshipService.rejectFriendRequest(id, recipientId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Friend request declined.',
      data: request,
    });
  } catch (err) {
    next(err);
  }
}

export async function cancelFriendRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const senderId = req.user!.id;
    const { id } = req.params;

    const request = await friendshipService.cancelFriendRequest(id, senderId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Friend request cancelled.',
      data: request,
    });
  } catch (err) {
    next(err);
  }
}

export async function listFriends(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const friends = await friendshipService.listFriends(userId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Friends list retrieved.',
      data: friends,
    });
  } catch (err) {
    next(err);
  }
}
