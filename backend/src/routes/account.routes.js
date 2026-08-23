/**
 * Escrow account routes. Mounted under /api/v1.
 */

import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  listAccounts,
  createAccount,
  listAccountHistory,
} from '../controllers/account.controller.js';

const router = Router();

router.get('/accounts', asyncHandler(listAccounts));
router.post('/accounts', asyncHandler(createAccount));
router.get('/accounts/:id/reconciliations', asyncHandler(listAccountHistory));

export default router;
