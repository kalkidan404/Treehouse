import { Router } from 'express';
import { requireAuth, optionalAuth } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { uploadSingle } from '../middlewares/upload.middleware.js';
import { clubInviteLimiter, uploadLimiter } from '../middlewares/rateLimit.middleware.js';
import * as schemas from '../schemas/club.schema.js';
import * as invitationSchemas from '../schemas/clubInvitation.schema.js';
import * as clubController from '../controllers/club.controller.js';
import * as membershipController from '../controllers/clubMembership.controller.js';
import * as invitationController from '../controllers/clubInvitation.controller.js';
import * as joinRequestController from '../controllers/clubJoinRequest.controller.js';

const router = Router();

// Discover & My Clubs
router.get('/discover', optionalAuth, validate({ query: schemas.listClubsQuerySchema }), clubController.listDiscoverClubs);
router.get('/mine', requireAuth, clubController.listMyClubs);

// Club CRUD
router.post('/', requireAuth, validate({ body: schemas.createClubSchema }), clubController.createClub);
router.get('/:id', optionalAuth, validate({ params: schemas.clubIdParamSchema }), clubController.getClub);
router.patch('/:id', requireAuth, validate({ params: schemas.clubIdParamSchema, body: schemas.updateClubSchema }), clubController.updateClub);
router.delete('/:id', requireAuth, validate({ params: schemas.clubIdParamSchema }), clubController.deleteClub);

// Club Cover
router.put('/:id/cover', requireAuth, uploadLimiter, uploadSingle('file'), validate({ params: schemas.clubIdParamSchema }), clubController.uploadCover);
router.delete('/:id/cover', requireAuth, validate({ params: schemas.clubIdParamSchema }), clubController.removeCover);

// Joining & Join Requests
router.post('/:id/join', requireAuth, validate({ params: schemas.clubIdParamSchema }), membershipController.joinClub);
router.post('/:id/join-requests', requireAuth, validate({ params: schemas.clubIdParamSchema }), joinRequestController.createJoinRequest);
router.get('/:id/join-requests', requireAuth, validate({ params: schemas.clubIdParamSchema }), joinRequestController.listClubJoinRequests);

// Invitations for club
router.post('/:id/invitations', requireAuth, clubInviteLimiter, validate({ params: schemas.clubIdParamSchema, body: invitationSchemas.createClubInvitationSchema }), invitationController.inviteUser);
router.get('/:id/invitations', requireAuth, validate({ params: schemas.clubIdParamSchema }), invitationController.listClubInvitations);

// Membership management
router.get('/:id/members', requireAuth, validate({ params: schemas.clubIdParamSchema }), membershipController.listMembers);
router.delete('/:id/members/:userId', requireAuth, validate({ params: schemas.clubMemberParamSchema }), membershipController.removeMember);
router.post('/:id/leave', requireAuth, validate({ params: schemas.clubIdParamSchema }), membershipController.leaveClub);
router.post('/:id/transfer-ownership', requireAuth, validate({ params: schemas.clubIdParamSchema, body: schemas.transferOwnershipSchema }), membershipController.transferOwnership);

export default router;
