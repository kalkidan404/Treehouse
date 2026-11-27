import { Request, Response, NextFunction } from 'express';
import * as listingService from '../services/listing.service.js';
import { ApiError } from '../lib/errors.js';

export async function createListing(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = req.user!.id;
    const listing = await listingService.createListing(ownerId, req.body);

    res.status(201).json({
      statusCode: 201,
      success: true,
      message: 'Listing created successfully. Upload photos to publish it.',
      data: listing,
    });
  } catch (err) {
    next(err);
  }
}

export async function getListing(req: Request, res: Response, next: NextFunction) {
  try {
    const viewerId = req.user?.id || null;
    const { id } = req.params;
    const listing = await listingService.getListingDetail(id, viewerId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Listing details retrieved.',
      data: listing,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateListing(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = req.user!.id;
    const { id } = req.params;
    const updated = await listingService.updateListing(ownerId, id, req.body);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Listing updated successfully.',
      data: updated,
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteListing(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = req.user!.id;
    const { id } = req.params;
    await listingService.deleteListing(ownerId, id);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Listing deleted successfully.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}

export async function setAvailability(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = req.user!.id;
    const { id } = req.params;
    const { availability } = req.body;
    const updated = await listingService.setListingAvailability(ownerId, id, availability);

    res.json({
      statusCode: 200,
      success: true,
      message: `Listing is now ${availability.toLowerCase()}.`,
      data: updated,
    });
  } catch (err) {
    next(err);
  }
}

export async function uploadImage(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = req.user!.id;
    const { id } = req.params;
    if (!req.file) {
      throw new ApiError(400, 'NO_FILE', 'No photo uploaded.');
    }

    const image = await listingService.uploadListingImage(ownerId, id, req.file.buffer);

    res.status(201).json({
      statusCode: 201,
      success: true,
      message: 'Photo uploaded successfully.',
      data: image,
    });
  } catch (err) {
    next(err);
  }
}

export async function reorderImages(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = req.user!.id;
    const { id } = req.params;
    const { imageIds } = req.body;
    await listingService.reorderListingImages(ownerId, id, imageIds);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Photos reordered successfully.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}

export async function removeImage(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = req.user!.id;
    const { id, imageId } = req.params;
    await listingService.removeListingImage(ownerId, id, imageId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Photo removed successfully.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}

export async function getMyShelf(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = req.user!.id;
    const listings = await listingService.getMyShelf(ownerId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'My Shelf retrieved successfully.',
      data: listings,
    });
  } catch (err) {
    next(err);
  }
}
