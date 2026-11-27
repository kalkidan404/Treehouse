import { Request, Response, NextFunction } from 'express';
import * as discoveryService from '../services/discovery.service.js';

export async function listListings(req: Request, res: Response, next: NextFunction) {
  try {
    const viewerId = req.user?.id || null;
    const result = await discoveryService.searchListings(req.query as any, viewerId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Listings retrieved successfully.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function getHome(req: Request, res: Response, next: NextFunction) {
  try {
    const viewerId = req.user?.id || null;
    const home = await discoveryService.getHomeContent(viewerId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Home shelves retrieved successfully.',
      data: home,
    });
  } catch (err) {
    next(err);
  }
}
