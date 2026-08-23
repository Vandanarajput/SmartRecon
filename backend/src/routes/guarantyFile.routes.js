/**
 * Guaranty file routes. Mounted under /api/v1.
 */

import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  listFiles,
  createFile,
  updateFile,
  deleteFile,
} from '../controllers/guarantyFile.controller.js';

const router = Router();

router.get('/accounts/:id/files', asyncHandler(listFiles));
router.post('/accounts/:id/files', asyncHandler(createFile));
router.patch('/files/:fileId', asyncHandler(updateFile));
router.delete('/files/:fileId', asyncHandler(deleteFile));

export default router;
