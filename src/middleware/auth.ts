import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";

import { config } from "../config.js";

type TokenPayload = {
  euid: string | null;
  id: number;
  name: string;
  role: "guest" | "student";
};

export const issueToken = (user: TokenPayload): string =>
  jwt.sign(user, config.jwtSecret, { expiresIn: "7d" });

export const requireAuth = (
  request: Request,
  response: Response,
  next: NextFunction
): void => {
  const authorizationHeader = request.headers.authorization;
  const bearerToken = authorizationHeader?.startsWith("Bearer ")
    ? authorizationHeader.slice("Bearer ".length)
    : undefined;

  const token = request.cookies.token ?? bearerToken;

  if (!token) {
    response.status(401).json({ error: "Not authenticated" });
    return;
  }

  try {
    request.user = jwt.verify(token, config.jwtSecret) as TokenPayload;
    next();
  } catch {
    response.status(401).json({ error: "Invalid or expired token" });
  }
};
