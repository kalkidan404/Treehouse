import { Request, Response, NextFunction } from 'express';
import * as collectionService from '../services/collection.service.js';

export async function getMyCollection(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const items = await collectionService.getUserCollection(userId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Collection retrieved successfully.',
      data: items,
    });
  } catch (err) {
    next(err);
  }
}

export async function addCollectionItem(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const item = await collectionService.addCollectionItem(userId, req.body);

    res.status(201).json({
      statusCode: 201,
      success: true,
      message: 'Book added to collection.',
      data: item,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateCollectionItem(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const { itemId } = req.params;
    const item = await collectionService.updateCollectionItem(userId, itemId, req.body);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Collection book updated.',
      data: item,
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteCollectionItem(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const { itemId } = req.params;
    await collectionService.deleteCollectionItem(userId, itemId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Book removed from collection.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}
