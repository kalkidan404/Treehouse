import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import * as schemas from '../schemas/clubInvitation.schema.js';
import * as controller from '../controllers/clubInvitation.controller.js';

const router = Router();

router.use(requireAuth);

router.get('/', controller.listMyInvitations);
router.get('/:id/preview', validate({ params: schemas.clubInvitationIdParamSchema }), controller.getInvitationPreview);
router.post('/:id/accept', validate({ params: schemas.clubInvitationIdParamSchema }), controller.acceptInvitation);
router.post('/:id/decline', validate({ params: schemas.clubInvitationIdParamSchema }), controller.declineInvitation);
router.post('/:id/cancel', validate({ params: schemas.clubInvitationIdParamSchema }), controller.cancelInvitation);

export default router;
