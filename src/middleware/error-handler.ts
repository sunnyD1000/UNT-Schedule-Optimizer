import type { NextFunction, Request, Response } from "express";

export const notFoundHandler = (
  request: Request,
  response: Response,
  _next: NextFunction
): void => {
  response.status(404).json({
    error: "Not Found",
    message: `Route ${request.method} ${request.originalUrl} was not found`
  });
};

export const errorHandler = (
  error: unknown,
  _request: Request,
  response: Response,
  _next: NextFunction
): void => {
  console.error(error);

  response.status(500).json({
    error: "Internal Server Error",
    message: error instanceof Error ? error.message : "Unexpected failure"
  });
};
