import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import authRoutes from "./routes/auth.routes.ts";
import userRoutes from "./routes/user.routes.ts";
import exerciseRoutes from "./routes/exercise.routes.ts";
import planRoutes from "./routes/plan.routes.ts";
import sessionRoutes from "./routes/session.routes.ts";
import trackerRoutes from "./routes/tracker.routes.ts";
import aiRoutes from "./routes/ai.routes.ts";

const app = express();
const PORT = process.env.PORT || 5001;

app.use(helmet());
app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    credentials: true,
  })
);
app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());

app.get("/api/health", (_req, res) => {
  res.status(200).json({ status: "ok", service: "algorhythm-api", timestamp: new Date().toISOString() });
});

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/exercises", exerciseRoutes);
app.use("/api/plans", planRoutes);
app.use("/api/sessions", sessionRoutes);
app.use("/api/ai", aiRoutes); // FR6 feedback loop: check, approve, dismiss
app.use("/api", trackerRoutes); // Gym-Floor Tracker: history, last-sets, complete, pivot (after the more specific routers)

app.listen(PORT, () => {
  console.log(`🚀 Algorhythm API running on http://localhost:${PORT}`);
});
