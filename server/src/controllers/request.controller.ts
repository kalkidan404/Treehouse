import { Request, Response, NextFunction } from 'express';
import * as requestService from '../services/request.service.js';

export async function createRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const requesterId = req.user!.id;
    const { id: listingId } = req.params;
    const { requestedMethod, note } = req.body;

    const request = await requestService.createBookRequest(
      requesterId,
      listingId,
      requestedMethod,
      note
    );

    res.status(201).json({
      statusCode: 201,
      success: true,
      message: 'Book request sent to the owner.',
      data: request,
    });
  } catch (err) {
    next(err);
  }
}

export async function listRequests(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const { direction, status, listingId, cursor, limit } = req.query as any;

    const result = await requestService.listRequests(
      userId,
      direction,
      status,
      listingId,
      cursor,
      limit
    );

    res.json({
      statusCode: 200,
      success: true,
      message: 'Requests retrieved successfully.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function getRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const { id } = req.params;
    const request = await requestService.getBookRequest(id, userId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Request details retrieved.',
      data: request,
    });
  } catch (err) {
    next(err);
  }
}

export async function cancelRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const requesterId = req.user!.id;
    const { id } = req.params;
    const request = await requestService.cancelBookRequest(id, requesterId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Request cancelled.',
      data: request,
    });
  } catch (err) {
    next(err);
  }
}

export async function acceptRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = req.user!.id;
    const { id } = req.params;
    const result = await requestService.acceptBookRequest(id, ownerId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Request accepted. Private conversation unlocked.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function rejectRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = req.user!.id;
    const { id } = req.params;
    const request = await requestService.rejectBookRequest(id, ownerId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Request declined.',
      data: request,
    });
  } catch (err) {
    next(err);
  }
}
