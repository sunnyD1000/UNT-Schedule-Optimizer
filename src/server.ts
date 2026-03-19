import express from "express";

import { config } from "./config.js";

const app = express();

app.get("/api/health", (_request, response) => {
  response.json({ ok: true, service: "untangle-backend" });
});

app.listen(config.port, () => {
  console.log(`UNTangle backend listening on http://localhost:${config.port}`);
});
