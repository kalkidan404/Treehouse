import { Router } from 'express';
import { requireAuth, optionalAuth } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { uploadSingle } from '../middlewares/upload.middleware.js';
import { uploadLimiter } from '../middlewares/rateLimit.middleware.js';
import * as schemas from '../schemas/user.schema.js';
import * as controller from '../controllers/user.controller.js';

const router = Router();

// Current authenticated user actions
router.get('/me', requireAuth, controller.getMe);
router.patch('/me', requireAuth, validate({ body: schemas.updateProfileSchema }), controller.updateMe);
router.put('/me/avatar', requireAuth, uploadLimiter, uploadSingle('file'), controller.uploadAvatar);
router.delete('/me/avatar', requireAuth, controller.removeAvatar);
router.delete('/me', requireAuth, validate({ body: schemas.deleteAccountSchema }), controller.deleteAccount);
router.get('/me/listings', requireAuth, controller.getMyListings);

// Readers directory
router.get('/', optionalAuth, validate({ query: schemas.listReadersQuerySchema }), controller.listReaders);

// Public profile and nested sub-resources
router.get('/:username', optionalAuth, validate({ params: schemas.usernameParamSchema }), controller.getPublicProfile);
router.get('/:username/listings', optionalAuth, validate({ params: schemas.usernameParamSchema }), controller.getUserListings);
router.get('/:username/collection', optionalAuth, validate({ params: schemas.usernameParamSchema }), controller.getUserCollection);
router.get('/:username/friends', optionalAuth, validate({ params: schemas.usernameParamSchema }), controller.getUserFriends);
router.get('/:username/clubs', optionalAuth, validate({ params: schemas.usernameParamSchema }), controller.getUserClubs);

export default router;
