import { Router, Request, Response, NextFunction } from 'express';
import { z, ZodError } from 'zod';
import { prisma } from '../config/db';
import { authMiddleware } from '../middleware/authMiddleware';
import { generateAndSavePlan, PlanGenerationError } from '../services/aiPlanService';
import { pivotExercise } from '../services/pivotService';
import { runFeedbackCheck, approveProposal, dismissProposal } from '../services/adaptationService';

const router = Router();
router.use(authMiddleware);                                   // JWT on every AI route (NFR1)
const uid = (req: Request) => (req as any).user.id as number; // set by authMiddleware
const idParam = (req: Request, k = 'id') => z.coerce.number().int().positive().parse(req.params[k]);

const wrap = (fn: (req: Request, res: Response) => Promise<unknown>) => async (req: Request, res: Response, next: NextFunction) => {
  try { await fn(req, res); } catch (e) { next(e); }
};

// POST /api/plans/generate
router.post('/plans/generate', wrap(async (req, res) => {
  const { weeks } = z.object({ weeks: z.number().int().min(1).max(12).default(4) }).parse(req.body ?? {});
  res.status(201).json(await generateAndSavePlan(uid(req), weeks));
}));

// POST /api/sessions/:id/pivot   body: { sessionExerciseId, reason }
router.post('/sessions/:id/pivot', wrap(async (req, res) => {
  const body = z.object({
    sessionExerciseId: z.number().int().positive(),
    reason: z.enum(['EQUIPMENT_TAKEN', 'JOINT_DISCOMFORT', 'SHORT_ON_TIME']),
  }).parse(req.body);
  res.json(await pivotExercise(uid(req), idParam(req), body.sessionExerciseId, body.reason));
}));

// GET /api/ai/check  → evaluates history, stores NEW proposals, returns all PENDING ones
router.get('/ai/check', wrap(async (req, res) => {
  await runFeedbackCheck(uid(req));
  res.json(await prisma.adaptationProposal.findMany({ where: { userId: uid(req), status: 'PENDING' }, orderBy: { createdAt: 'desc' } }));
}));

router.post('/ai/proposals/:id/approve', wrap(async (req, res) => res.json(await approveProposal(uid(req), idParam(req)))));
router.post('/ai/proposals/:id/dismiss', wrap(async (req, res) => res.json(await dismissProposal(uid(req), idParam(req)))));

// GET /api/ai/decisions?planId=&kind=  → feeds LogicInspector drawer (own rows only)
router.get('/ai/decisions', wrap(async (req, res) => {
  const q = z.object({ planId: z.coerce.number().int().optional(), kind: z.string().optional() }).parse(req.query);
  res.json(await prisma.aiDecisionLog.findMany({
    where: { userId: uid(req), ...(q.planId && { planId: q.planId }), ...(q.kind && { kind: q.kind }) },
    orderBy: { createdAt: 'desc' }, take: 20,
  }));
}));

// Central error mapper (mount once, or reuse your global handler)
router.use((e: any, _req: Request, res: Response, _next: NextFunction) => {
  if (e instanceof ZodError) return res.status(400).json({ error: 'Invalid request', details: e.issues });
  if (e instanceof PlanGenerationError) return res.status(502).json({ error: 'AI plan could not be validated. Please try again.', issues: e.issues });
  res.status(e.status ?? 500).json({ error: e.status ? e.message : 'Internal error' });
});

export default router;   // app.use('/api', aiRoutes)
