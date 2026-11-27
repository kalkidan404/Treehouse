import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { bookRequestLimiter } from '../middlewares/rateLimit.middleware.js';
import * as schemas from '../schemas/request.schema.js';
import * as controller from '../controllers/request.controller.js';

const router = Router();

router.use(requireAuth);

router.get('/', validate({ query: schemas.listRequestsQuerySchema }), controller.listRequests);
router.get('/:id', validate({ params: schemas.requestIdParamSchema }), controller.getRequest);
router.post('/:id/cancel', validate({ params: schemas.requestIdParamSchema }), controller.cancelRequest);
router.post('/:id/accept', validate({ params: schemas.requestIdParamSchema }), controller.acceptRequest);
router.post('/:id/reject', validate({ params: schemas.requestIdParamSchema }), controller.rejectRequest);

export default router;
