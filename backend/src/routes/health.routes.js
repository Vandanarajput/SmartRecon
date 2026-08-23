/**
 * Health check route.
 *
 * Routes declare which URL maps to which controller, and nothing else.
 * Mounted at the root rather than under /api, because uptime monitors and load
 * balancers conventionally expect /health at the top level.
 */

import { Router } from 'express';
import { getHealth } from '../controllers/health.controller.js';

const router = Router();

router.get('/health', getHealth);

export default router;
