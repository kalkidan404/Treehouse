import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import * as schemas from '../schemas/collection.schema.js';
import * as controller from '../controllers/collection.controller.js';

const router = Router();

router.use(requireAuth);

router.get('/', controller.getMyCollection);
router.post('/', validate({ body: schemas.addCollectionItemSchema }), controller.addCollectionItem);
router.patch(
  '/:itemId',
  validate({ params: schemas.collectionItemIdParamSchema, body: schemas.updateCollectionItemSchema }),
  controller.updateCollectionItem
);
router.delete(
  '/:itemId',
  validate({ params: schemas.collectionItemIdParamSchema }),
  controller.deleteCollectionItem
);

export default router;
