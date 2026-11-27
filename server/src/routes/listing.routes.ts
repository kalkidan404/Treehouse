import { Router } from 'express';
import { requireAuth, optionalAuth } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { uploadSingle } from '../middlewares/upload.middleware.js';
import { listingLimiter, uploadLimiter, bookRequestLimiter } from '../middlewares/rateLimit.middleware.js';
import * as schemas from '../schemas/listing.schema.js';
import * as requestSchemas from '../schemas/request.schema.js';
import * as controller from '../controllers/listing.controller.js';
import * as requestController from '../controllers/request.controller.js';

const router = Router();

router.post(
  '/:id/requests',
  requireAuth,
  bookRequestLimiter,
  validate({ params: schemas.listingIdParamSchema, body: requestSchemas.createBookRequestSchema }),
  requestController.createRequest
);

router.post(
  '/',
  requireAuth,
  listingLimiter,
  validate({ body: schemas.createListingSchema }),
  controller.createListing
);

router.get('/:id', optionalAuth, validate({ params: schemas.listingIdParamSchema }), controller.getListing);

router.patch(
  '/:id',
  requireAuth,
  validate({ params: schemas.listingIdParamSchema, body: schemas.updateListingSchema }),
  controller.updateListing
);

router.delete('/:id', requireAuth, validate({ params: schemas.listingIdParamSchema }), controller.deleteListing);

router.patch(
  '/:id/availability',
  requireAuth,
  validate({ params: schemas.listingIdParamSchema, body: schemas.setAvailabilitySchema }),
  controller.setAvailability
);

router.post(
  '/:id/images',
  requireAuth,
  uploadLimiter,
  uploadSingle('file'),
  validate({ params: schemas.listingIdParamSchema }),
  controller.uploadImage
);

router.put(
  '/:id/images/order',
  requireAuth,
  validate({ params: schemas.listingIdParamSchema, body: schemas.reorderImagesSchema }),
  controller.reorderImages
);

router.delete(
  '/:id/images/:imageId',
  requireAuth,
  validate({ params: schemas.listingImageParamsSchema }),
  controller.removeImage
);

export default router;
