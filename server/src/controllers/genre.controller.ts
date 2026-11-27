import { Request, Response, NextFunction } from 'express';
import * as genreService from '../services/genre.service.js';

export async function listGenres(_req: Request, res: Response, next: NextFunction) {
  try {
    const genres = await genreService.getAllGenres();

    res.json({
      statusCode: 200,
      success: true,
      message: 'Genres retrieved successfully.',
      data: genres,
    });
  } catch (err) {
    next(err);
  }
}
