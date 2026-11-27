import { Router } from 'express';
import { requireAdmin } from '../middlewares/auth.middleware.js';
import * as controller from '../controllers/admin.controller.js';

const router = Router();

router.use(requireAdmin);

// Reports
router.get('/reports', controller.listReports);
router.post('/reports/:id/resolve', controller.resolveReport);

// Listings
router.post('/listings/:id/hide', controller.hideListing);
router.post('/listings/:id/unhide', controller.unhideListing);

// Users
router.post('/users/:id/suspend', controller.suspendUser);
router.post('/users/:id/unsuspend', controller.unsuspendUser);

export default router;
