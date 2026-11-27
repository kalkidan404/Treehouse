import { Request, Response, NextFunction } from 'express';
import * as notificationService from '../services/notification.service.js';
import { listNotificationsQuerySchema } from '../schemas/notification.schema.js';

export async function listNotifications(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const { unreadOnly, limit, cursor } = listNotificationsQuerySchema.parse(req.query);

    const result = await notificationService.listNotifications(
      userId,
      unreadOnly,
      limit,
      cursor
    );

    res.json({
      statusCode: 200,
      success: true,
      message: 'Notifications retrieved successfully.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function getUnreadCount(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const count = await notificationService.getUnreadNotificationCount(userId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Unread count retrieved successfully.',
      data: { count },
    });
  } catch (err) {
    next(err);
  }
}

export async function markRead(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const { id } = req.params;

    await notificationService.markNotificationRead(userId, id);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Notification marked as read.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}

export async function markAllRead(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;

    await notificationService.markAllNotificationsRead(userId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'All notifications marked as read.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}
