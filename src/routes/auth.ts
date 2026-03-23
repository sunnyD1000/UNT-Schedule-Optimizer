import crypto from "node:crypto";
import { Router } from "express";

import { db } from "../db/database.js";
import { issueToken, requireAuth } from "../middleware/auth.js";

const router = Router();

const guestInsertStatement = db.prepare(`
  INSERT INTO users (unt_euid, display_name, role)
  VALUES (NULL, @displayName, 'guest')
`);

const userByIdStatement = db.prepare("SELECT * FROM users WHERE id = ?");

const guestCookieOptions = {
  httpOnly: true,
  maxAge: 24 * 60 * 60 * 1000,
  sameSite: "lax" as const
};

router.post("/guest", (_request, response) => {
  const displayName = `Guest_${crypto.randomUUID().slice(0, 8)}`;

  const result = guestInsertStatement.run({ displayName });
  const user = userByIdStatement.get(result.lastInsertRowid) as
    | { display_name: string; id: number; role: "guest"; unt_euid: null }
    | undefined;

  if (!user) {
    response.status(500).json({ error: "Guest session could not be created" });
    return;
  }

  const token = issueToken({
    euid: user.unt_euid,
    id: user.id,
    name: user.display_name,
    role: user.role
  });

  response.cookie("token", token, guestCookieOptions);
  response.status(201).json({
    user: {
      id: user.id,
      name: user.display_name,
      role: user.role
    }
  });
});

router.get("/me", requireAuth, (request, response) => {
  response.json({ user: request.user });
});

router.post("/logout", (_request, response) => {
  response.clearCookie("token");
  response.json({ ok: true });
});

export default router;
