import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import * as schemas from '../schemas/clubJoinRequest.schema.js';
import * as controller from '../controllers/clubJoinRequest.controller.js';

const router = Router();

router.use(requireAuth);

router.get('/', controller.listMyJoinRequests);
router.post('/:id/cancel', validate({ params: schemas.clubJoinRequestIdParamSchema }), controller.cancelJoinRequest);
router.post('/:id/approve', validate({ params: schemas.clubJoinRequestIdParamSchema }), controller.approveJoinRequest);
router.post('/:id/reject', validate({ params: schemas.clubJoinRequestIdParamSchema }), controller.rejectJoinRequest);

export default router;
