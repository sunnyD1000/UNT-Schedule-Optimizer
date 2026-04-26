import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";

import { config } from "./config.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import authRoutes from "./routes/auth.js";
import courseRoutes from "./routes/courses.js";
import gradeRoutes from "./routes/grades.js";
import rmpRoutes from "./routes/rmp.js";
import scheduleRoutes from "./routes/schedules.js";

const app = express();

app.use(
  cors({
    credentials: true,
    origin: config.corsAllowedOrigins
  })
);
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.use("/api/auth", authRoutes);
app.use("/api/courses", courseRoutes);
app.use("/api/grades", gradeRoutes);
app.use("/api/rmp", rmpRoutes);
app.use("/api/schedules", scheduleRoutes);

app.get("/api/health", (_request, response) => {
  response.json({ ok: true, service: "untangle-backend" });
});

app.use(notFoundHandler);
app.use(errorHandler);

app.listen(config.port, () => {
  console.log(`UNTangle backend listening on http://localhost:${config.port}`);
});
