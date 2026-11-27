import { Router } from 'express';
import { optionalAuth } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import * as schemas from '../schemas/discovery.schema.js';
import * as controller from '../controllers/discovery.controller.js';

const router = Router();

router.get('/listings', optionalAuth, validate({ query: schemas.listListingsQuerySchema }), controller.listListings);
router.get('/home', optionalAuth, controller.getHome);

export default router;
