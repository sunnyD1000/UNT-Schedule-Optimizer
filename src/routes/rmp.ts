import { Router } from "express";

import { getRmpProfileUrl, searchProfessor } from "../lib/rmp.js";

const router = Router();

router.get("/", async (request, response, next) => {
  const firstName = typeof request.query.firstName === "string" ? request.query.firstName.trim() : "";
  const lastName = typeof request.query.lastName === "string" ? request.query.lastName.trim() : "";

  if (!lastName) {
    response.status(400).json({ error: "lastName is required" });
    return;
  }

  try {
    const professor = await searchProfessor(firstName, lastName);

    if (!professor) {
      response.json({ found: false });
      return;
    }

    response.json({
      found: true,
      professor: {
        ...professor,
        profileUrl: getRmpProfileUrl(professor.legacyId)
      }
    });
  } catch (error) {
    next(error);
  }
});

export default router;
