import http from "node:http";
import { Socket } from "node:net";
import type { Express, Request, Response } from "express";
import { app } from "../app.js";
import {
  listCatalog,
  getPracticeSummary,
  listPracticeProblems,
} from "../catalog/algorithmCatalog.js";
import {
  VisualizerConfigSchema,
  validateTraceInvariants,
  type VisualizerConfig,
} from "../../../shared/index.js";

function invokeApp<T = Record<string, unknown>>(
  targetApp: Express,
  method: string,
  url: string,
  body?: unknown
): Promise<{ status: number; body: T }> {
  return new Promise((resolve, reject) => {
    const socket = new Socket();
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.headers = { host: "localhost" };

    const res = new http.ServerResponse(req);
    let raw = "";

    res.write = ((chunk: string | Uint8Array) => {
      if (chunk) {
        raw += typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
      }
      return true;
    }) as typeof res.write;

    res.end = ((chunk?: string | Uint8Array) => {
      if (chunk) {
        raw += typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
      }
      let parsed: unknown = raw;
      try {
        parsed = raw ? JSON.parse(raw) : {};
      } catch {
        // leave raw
      }
      resolve({ status: res.statusCode, body: parsed as T });
      return res;
    }) as typeof res.end;

    if (body !== undefined) {
      const serialized = JSON.stringify(body);
      req.headers["content-type"] = "application/json";
      req.headers["content-length"] = Buffer.byteLength(serialized).toString();
      req.push(serialized);
    }
    req.push(null);

    targetApp(
      req as unknown as Request,
      res as unknown as Response,
      (err: unknown) => {
        if (err) reject(err);
      }
    );
  });
}

interface AuditRow {
  slug: string;
  category: string;
  template: string;
  builder: string;
  steps: number;
  validator: string;
  status: "PASS" | "FAIL";
  error?: string;
}

function pad(value: string | number, width: number): string {
  const s = String(value);
  return s.length >= width ? s : s + " ".repeat(width - s.length);
}

async function main() {
  const { topics } = listCatalog();
  const rows: AuditRow[] = [];

  for (const topic of topics) {
    const res = await invokeApp<{
      config?: VisualizerConfig;
      mode?: string;
      message?: string;
    }>(app, "POST", `/api/catalog/${topic.slug}/generate`, {
      language: "python",
    });

    if (res.status !== 200 || !res.body.config) {
      rows.push({
        slug: topic.slug,
        category: topic.category,
        template: topic.template,
        builder: res.body.mode ?? "none",
        steps: 0,
        validator: `HTTP ${res.status}`,
        status: "FAIL",
        error: res.body.message ?? `HTTP ${res.status}`,
      });
      continue;
    }

    const config = res.body.config;
    const schemaCheck = VisualizerConfigSchema.safeParse(config);
    const invariantCheck = validateTraceInvariants(config);
    const templateMatches = config.meta.template === topic.template;
    const verified = config.meta.verification?.verified === true;
    const stepCount = config.steps?.length ?? 0;

    const failures: string[] = [];
    if (!schemaCheck.success) failures.push("Zod schema mismatch");
    if (!invariantCheck.valid) failures.push(invariantCheck.errors.join("; "));
    if (!templateMatches) {
      failures.push(`Expected template ${topic.template}, got ${config.meta.template}`);
    }
    if (!verified) failures.push("meta.verification.verified !== true");
    if (stepCount < 1) failures.push("steps.length < 1");

    rows.push({
      slug: topic.slug,
      category: topic.category,
      template: config.meta.template,
      builder: config.meta.verification?.source ?? res.body.mode ?? "unknown",
      steps: stepCount,
      validator: invariantCheck.valid ? "VALID" : `ERR(${invariantCheck.errors.length})`,
      status: failures.length === 0 ? "PASS" : "FAIL",
      ...(failures.length > 0 ? { error: failures.join(" | ") } : {}),
    });
  }

  const colWidths = {
    slug: Math.max(4, ...rows.map((r) => r.slug.length)),
    category: Math.max(8, ...rows.map((r) => r.category.length)),
    template: Math.max(8, ...rows.map((r) => r.template.length)),
    builder: Math.max(7, ...rows.map((r) => r.builder.length)),
    steps: 5,
    validator: 9,
    status: 6,
  };

  const header = [
    pad("SLUG", colWidths.slug),
    pad("CATEGORY", colWidths.category),
    pad("TEMPLATE", colWidths.template),
    pad("BUILDER", colWidths.builder),
    pad("STEPS", colWidths.steps),
    pad("VALIDATOR", colWidths.validator),
    pad("STATUS", colWidths.status),
  ].join(" | ");

  console.log(header);
  console.log("-".repeat(header.length));

  for (const row of rows) {
    console.log(
      [
        pad(row.slug, colWidths.slug),
        pad(row.category, colWidths.category),
        pad(row.template, colWidths.template),
        pad(row.builder, colWidths.builder),
        pad(row.steps, colWidths.steps),
        pad(row.validator, colWidths.validator),
        pad(row.status, colWidths.status),
      ].join(" | ")
    );
    if (row.error) {
      console.error(`  -> ERROR (${row.slug}): ${row.error}`);
    }
  }

  const passed = rows.filter((r) => r.status === "PASS").length;
  const problems = listPracticeProblems();
  const summary = getPracticeSummary();

  console.log("");
  console.log(`${passed}/${rows.length} patterns passed`);
  console.log(
    `Practice coverage: ${problems.length} problems across ${summary.byCategory.length} categories`
  );

  if (passed !== rows.length) {
    process.exitCode = 1;
  }
}

void main();
