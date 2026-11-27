import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import * as schemas from '../schemas/notification.schema.js';
import * as controller from '../controllers/notification.controller.js';

const router = Router();

router.use(requireAuth);

router.get('/', validate({ query: schemas.listNotificationsQuerySchema }), controller.listNotifications);
router.get('/unread-count', controller.getUnreadCount);
router.post('/read-all', controller.markAllRead);
router.post('/:id/read', validate({ params: schemas.markNotificationReadParamsSchema }), controller.markRead);

export default router;
