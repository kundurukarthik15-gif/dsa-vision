import { Router, type Request, type Response } from "express";
import {
  getPracticeSummary,
  listPracticeProblems,
} from "../catalog/algorithmCatalog.js";

export function createPracticeRouter(): Router {
  const router = Router();

  router.get("/problems", (req: Request, res: Response) => {
    const category = typeof req.query.category === "string" ? req.query.category : undefined;
    const pattern = typeof req.query.pattern === "string" ? req.query.pattern : undefined;
    const search = typeof req.query.search === "string" ? req.query.search : undefined;
    const difficulty =
      typeof req.query.difficulty === "string" ? req.query.difficulty : undefined;

    const problems = listPracticeProblems({ category, pattern, search, difficulty });
    return res.status(200).json({
      problems,
      total: problems.length,
    });
  });

  router.get("/summary", (_req: Request, res: Response) => {
    return res.status(200).json(getPracticeSummary());
  });

  return router;
}
