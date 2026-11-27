import { Request, Response, NextFunction } from 'express';
import * as clubService from '../services/club.service.js';
import { ApiError } from '../lib/errors.js';

export async function createClub(req: Request, res: Response, next: NextFunction) {
  try {
    const creatorId = req.user!.id;
    const club = await clubService.createClub(creatorId, req.body);

    res.status(201).json({
      statusCode: 201,
      success: true,
      message: 'Book club created successfully.',
      data: club,
    });
  } catch (err) {
    next(err);
  }
}

export async function listDiscoverClubs(req: Request, res: Response, next: NextFunction) {
  try {
    const { q, genre, cursor, limit } = req.query as any;
    const result = await clubService.listPublicClubs({ q, genre, cursor, limit });

    res.json({
      statusCode: 200,
      success: true,
      message: 'Public clubs retrieved.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function listMyClubs(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const clubs = await clubService.listMyClubs(userId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Your clubs retrieved.',
      data: clubs,
    });
  } catch (err) {
    next(err);
  }
}

export async function getClub(req: Request, res: Response, next: NextFunction) {
  try {
    const viewerId = req.user?.id || null;
    const { id } = req.params;
    const club = await clubService.getClubDetail(id, viewerId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Club details retrieved.',
      data: club,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateClub(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = req.user!.id;
    const { id } = req.params;
    const updated = await clubService.updateClub(ownerId, id, req.body);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Club updated successfully.',
      data: updated,
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteClub(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = req.user!.id;
    const { id } = req.params;
    await clubService.deleteClub(ownerId, id);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Club deleted successfully.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}

export async function uploadCover(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = req.user!.id;
    const { id } = req.params;
    if (!req.file) {
      throw new ApiError(400, 'NO_FILE', 'No cover photo uploaded.');
    }

    const coverUrl = await clubService.uploadClubCover(ownerId, id, req.file.buffer);

    res.status(201).json({
      statusCode: 201,
      success: true,
      message: 'Club cover updated.',
      data: { coverUrl },
    });
  } catch (err) {
    next(err);
  }
}

export async function removeCover(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = req.user!.id;
    const { id } = req.params;
    await clubService.removeClubCover(ownerId, id);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Club cover removed.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}
