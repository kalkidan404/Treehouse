import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { messageLimiter } from '../middlewares/rateLimit.middleware.js';
import * as schemas from '../schemas/conversation.schema.js';
import * as controller from '../controllers/conversation.controller.js';

const router = Router();

router.use(requireAuth);

router.get('/', controller.listConversations);
router.post('/private', validate({ body: schemas.openPrivateConversationSchema }), controller.openPrivateConversation);
router.get('/:id', validate({ params: schemas.conversationIdParamSchema }), controller.getConversation);
router.get('/:id/messages', validate({ params: schemas.conversationIdParamSchema, query: schemas.listMessagesQuerySchema }), controller.listMessages);
router.post('/:id/messages', messageLimiter, validate({ params: schemas.conversationIdParamSchema, body: schemas.sendMessageSchema }), controller.sendMessage);
router.post('/:id/read', validate({ params: schemas.conversationIdParamSchema }), controller.markRead);

export default router;
