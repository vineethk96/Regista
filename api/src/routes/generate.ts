import { Router } from 'express';

const router = Router();

// Stubs — implemented in Phase 6
router.post('/analyze-jd', (_req, res) => {
  res.status(501).json({ error: 'Not implemented yet' });
});

router.post('/resume', (_req, res) => {
  res.status(501).json({ error: 'Not implemented yet' });
});

export default router;
