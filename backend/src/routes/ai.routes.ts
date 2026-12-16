// FR6 closed loop (docs/api-contracts.md): mounted at /api/ai.
import { Router, type Response } from "express";
import { requireAuth, type AuthRequest } from "../middleware/auth.ts";
import { approveProposal, dismissProposal, runFeedbackCheck } from "../services/adaptationService.ts";

const router = Router();

const send = (res: Response, e: unknown) => {
  const err = e as { status?: number; message?: string; code?: string };
  if (err.status) { res.status(err.status).json({ error: err.message, code: err.code }); return; }
  console.error("AI route error:", e);
  res.status(500).json({ error: "Failed to run the feedback check" });
};

// GET /api/ai/check -> { proposals: [...] }  (pending ones, most important first)
router.get("/check", requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try { res.json({ proposals: await runFeedbackCheck(req.user!.id) }); } catch (e) { send(res, e); }
});

// POST /api/ai/proposals/:id/approve -> { applied, sessionsUpdated }
router.post("/proposals/:id/approve", requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try { res.json(await approveProposal(req.user!.id, String(req.params.id))); } catch (e) { send(res, e); }
});

// POST /api/ai/proposals/:id/dismiss -> { dismissed: true }
router.post("/proposals/:id/dismiss", requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try { res.json(await dismissProposal(req.user!.id, String(req.params.id))); } catch (e) { send(res, e); }
});

export default router;
