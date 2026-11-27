import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import * as schemas from '../schemas/friendship.schema.js';
import * as controller from '../controllers/friendship.controller.js';

const router = Router();

router.use(requireAuth);

router.post('/', validate({ body: schemas.sendFriendRequestSchema }), controller.sendFriendRequest);
router.get('/', validate({ query: schemas.listFriendRequestsQuerySchema }), controller.listFriendRequests);
router.post('/:id/accept', validate({ params: schemas.friendRequestIdParamSchema }), controller.acceptFriendRequest);
router.post('/:id/reject', validate({ params: schemas.friendRequestIdParamSchema }), controller.rejectFriendRequest);
router.post('/:id/cancel', validate({ params: schemas.friendRequestIdParamSchema }), controller.cancelFriendRequest);

export default router;
