import { Request, Response, NextFunction } from 'express';
import * as convService from '../services/conversation.service.js';

export async function listConversations(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const conversations = await convService.listUserConversations(userId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Conversations retrieved successfully.',
      data: conversations,
    });
  } catch (err) {
    next(err);
  }
}

export async function openPrivateConversation(req: Request, res: Response, next: NextFunction) {
  try {
    const userAId = req.user!.id;
    const { userId: userBId } = req.body;

    const conversation = await convService.getOrCreatePrivateConversation(userAId, userBId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Conversation opened.',
      data: conversation,
    });
  } catch (err) {
    next(err);
  }
}

export async function getConversation(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const { id } = req.params;

    const conversation = await convService.getConversationSummary(id, userId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Conversation retrieved.',
      data: conversation,
    });
  } catch (err) {
    next(err);
  }
}

export async function listMessages(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const { id } = req.params;
    const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : undefined;
    const limit = typeof req.query.limit === 'number' ? req.query.limit : undefined;

    const result = await convService.listConversationMessages(id, userId, cursor, limit);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Messages retrieved successfully.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function sendMessage(req: Request, res: Response, next: NextFunction) {
  try {
    const senderId = req.user!.id;
    const { id } = req.params;
    const { body } = req.body;

    const message = await convService.sendMessage(id, senderId, body);

    res.status(201).json({
      statusCode: 201,
      success: true,
      message: 'Message sent.',
      data: message,
    });
  } catch (err) {
    next(err);
  }
}

export async function markRead(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const { id } = req.params;

    await convService.markConversationRead(id, userId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Conversation marked as read.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}
