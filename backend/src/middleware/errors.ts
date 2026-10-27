import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
export const errorHandler: ErrorRequestHandler = (error: any, _request, response, _next) => {
  const status = error instanceof ZodError ? 400 : Number(error?.status || 500);
  if (status >= 500) console.error(error);
  const message = error instanceof ZodError
    ? error.issues.map((issue) => `${issue.path.join(".") || "request"}: ${issue.message}`).join("; ")
    : error?.message || "Server error.";
  response.status(status).json({ error: message });
};
