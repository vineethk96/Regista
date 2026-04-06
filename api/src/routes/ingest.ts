import { Router } from 'express';

const router = Router();

// Stubs — implemented in Phase 2
router.post('/resume', (_req, res) => {
  res.status(501).json({ error: 'Not implemented yet' });
});

router.post('/story', (_req, res) => {
  res.status(501).json({ error: 'Not implemented yet' });
});

router.post('/education', (_req, res) => {
  res.status(501).json({ error: 'Not implemented yet' });
});

router.post('/job', (_req, res) => {
  res.status(501).json({ error: 'Not implemented yet' });
});

export default router;
