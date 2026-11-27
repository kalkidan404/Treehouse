import { Router } from 'express';
import { validate } from '../middlewares/validate.middleware.js';
import * as schemas from '../schemas/auth.schema.js';
import * as controller from '../controllers/auth.controller.js';
import {
  loginLimiter,
  registerLimiter,
  forgotPasswordLimiter,
} from '../middlewares/rateLimit.middleware.js';

const router = Router();

router.post(
  '/register',
  registerLimiter,
  validate({ body: schemas.registerSchema }),
  controller.register
);

router.post(
  '/login',
  loginLimiter,
  validate({ body: schemas.loginSchema }),
  controller.login
);

router.post(
  '/refresh',
  controller.refresh
);

router.post(
  '/logout',
  controller.logout
);

router.post(
  '/password/forgot',
  forgotPasswordLimiter,
  validate({ body: schemas.forgotPasswordSchema }),
  controller.forgotPassword
);

router.post(
  '/password/reset',
  validate({ body: schemas.resetPasswordSchema }),
  controller.resetPassword
);

export default router;
