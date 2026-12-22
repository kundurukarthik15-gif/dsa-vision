import { Router, Request, Response } from "express";
import { z } from "zod";
import { SupportedCodeLanguageSchema } from "../../../shared/analysisSchema.js";
import { analyzeCode } from "../analyzer/codeAnalyzer.js";
import type { GeneratorDependencies } from "../generator/traceGenerator.js";

const AnalyzeRequestSchema = z.object({
  code: z.string().trim().min(1, "Code snippet is required.").max(20000),
  language: SupportedCodeLanguageSchema,
});

export interface AnalyzeRouterDeps {
  analyzeCode?: typeof analyzeCode;
  generatorDeps?: GeneratorDependencies;
}

export function createAnalyzeRouter(deps: AnalyzeRouterDeps = {}): Router {
  const router = Router();
  const runAnalyze = deps.analyzeCode ?? analyzeCode;

  router.post("/", async (req: Request, res: Response) => {
    const parsed = AnalyzeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Bad Request",
        message: "Request must include non-empty 'code' and valid 'language'.",
        details: parsed.error.flatten(),
      });
    }

    try {
      const analysis = await runAnalyze(parsed.data, deps.generatorDeps);
      return res.status(200).json({ analysis });
    } catch (err) {
      console.error("Failed to analyze code:", err);
      return res.status(500).json({
        error: "Internal Server Error",
        message: "Failed to analyze code.",
      });
    }
  });

  return router;
}
