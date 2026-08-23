/**
 * Reconciliation routes. Mounted under /api/v1.
 */

import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  createReconciliation,
  getReconciliation,
} from '../controllers/reconciliation.controller.js';

const router = Router();

router.post('/reconciliations', asyncHandler(createReconciliation));
router.get('/reconciliations/:id', asyncHandler(getReconciliation));

export default router;
