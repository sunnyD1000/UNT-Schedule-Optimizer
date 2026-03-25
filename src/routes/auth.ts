import crypto from "node:crypto";
import { Router } from "express";

import { config } from "../config.js";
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

type CasSuccessResponse = {
  serviceResponse?: {
    authenticationSuccess?: {
      attributes?: {
        displayName?: string;
      };
      user?: string;
    };
  };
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

router.get("/unt/login", (_request, response) => {
  const params = new URLSearchParams({ service: config.casServiceUrl });
  response.redirect(`${config.casBaseUrl}/login?${params.toString()}`);
});

router.get("/unt/callback", async (request, response) => {
  const ticket = typeof request.query.ticket === "string" ? request.query.ticket : undefined;

  if (!ticket) {
    response.status(400).json({ error: "Missing ticket" });
    return;
  }

  const params = new URLSearchParams({
    format: "JSON",
    service: config.casServiceUrl,
    ticket
  });

  try {
    const casResponse = await fetch(
      `${config.casBaseUrl}/serviceValidate?${params.toString()}`
    );

    if (!casResponse.ok) {
      response.status(502).json({ error: "CAS validation request failed" });
      return;
    }

    const casPayload = (await casResponse.json()) as CasSuccessResponse;
    const authentication = casPayload.serviceResponse?.authenticationSuccess;
    const euid = authentication?.user;

    if (!euid) {
      response.status(401).json({ error: "CAS validation failed" });
      return;
    }

    const displayName = authentication.attributes?.displayName ?? euid;

    db.prepare(`
      INSERT INTO users (unt_euid, display_name, role)
      VALUES (@euid, @displayName, 'student')
      ON CONFLICT(unt_euid) DO UPDATE SET display_name = excluded.display_name
    `).run({ displayName, euid });

    const user = db
      .prepare("SELECT * FROM users WHERE unt_euid = ?")
      .get(euid) as
      | { display_name: string; id: number; role: "student"; unt_euid: string }
      | undefined;

    if (!user) {
      response.status(500).json({ error: "User record could not be loaded" });
      return;
    }

    response.cookie(
      "token",
      issueToken({
        euid: user.unt_euid,
        id: user.id,
        name: user.display_name,
        role: user.role
      }),
      {
        ...guestCookieOptions,
        maxAge: 7 * 24 * 60 * 60 * 1000
      }
    );

    response.json({
      user: {
        id: user.id,
        name: user.display_name,
        role: user.role
      }
    });
  } catch (error) {
    response.status(500).json({
      error: "CAS callback failed",
      detail: error instanceof Error ? error.message : "Unknown error"
    });
  }
});

router.get("/me", requireAuth, (request, response) => {
  response.json({ user: request.user });
});

router.post("/logout", (_request, response) => {
  response.clearCookie("token");
  response.json({ ok: true });
});

export default router;
