import { Router } from 'express';
import * as controller from '../controllers/genre.controller.js';

const router = Router();

router.get('/', controller.listGenres);

export default router;
