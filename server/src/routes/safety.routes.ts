import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { reportLimiter } from '../middlewares/rateLimit.middleware.js';
import * as schemas from '../schemas/safety.schema.js';
import * as controller from '../controllers/safety.controller.js';

const router = Router();

router.use(requireAuth);

router.post('/reports', reportLimiter, validate({ body: schemas.createReportSchema }), controller.submitReport);
router.get('/blocks', controller.listBlocks);
router.post('/blocks', validate({ body: schemas.blockUserSchema }), controller.blockUser);
router.delete('/blocks/:userId', validate({ params: schemas.blockUserIdParamSchema }), controller.unblockUser);

export default router;
