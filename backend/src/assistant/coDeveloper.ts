import {
  AnalysisSchema,
  type CodeAnalysis,
  type SupportedCodeLanguage,
} from "../../../shared/analysisSchema.js";
import {
  callConfiguredLlm,
  detectLlmProvider,
  type GeneratorDependencies,
} from "../generator/traceGenerator.js";

export interface AssistantStepContext {
  index: number;
  totalSteps: number;
  line: number;
  title: string;
  explanation: string;
  vars: Record<string, number | null>;
}

export interface AssistantChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface AssistantChatInput {
  code: string;
  language: SupportedCodeLanguage;
  question: string;
  history?: AssistantChatMessage[];
  analysis?: CodeAnalysis;
  currentStep?: AssistantStepContext;
}

export interface AssistantChatResult {
  reply: string;
  mode: "llm" | "deterministic";
  referencedLines: number[];
}

const ASSISTANT_PROMPT = `You are the DSA Vision AI Co-Developer embedded beside the user's code editor and execution visualizer.
Answer clearly, concisely, and strictly grounded in the provided code, syntax/analysis findings, and current visualizer step state.
Never invent line numbers or variable values not shown in the context.`;

function extractReferencedLines(text: string, maxLines: number): number[] {
  const lines = new Set<number>();
  const regex = /\bline\s+(\d+)\b/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const num = Number(match[1]);
    if (Number.isInteger(num) && num >= 1 && num <= maxLines) {
      lines.add(num);
    }
  }
  return Array.from(lines);
}

function buildDeterministicReply(input: AssistantChatInput): string {
  const q = input.question.toLowerCase();
  const parts: string[] = [];

  if (input.analysis && !input.analysis.syntaxValid && input.analysis.confirmedErrors.length > 0) {
    const err = input.analysis.confirmedErrors[0]!;
    parts.push(`Confirmed syntax error on line ${err.line}: ${err.message}.`);
  }

  if (
    input.currentStep &&
    (q.includes("step") ||
      q.includes("line") ||
      q.includes("now") ||
      q.includes("why") ||
      q.includes("variable") ||
      q.includes("what"))
  ) {
    const varsSummary = Object.entries(input.currentStep.vars)
      .map(([k, v]) => `${k}=${v === null ? "null" : v}`)
      .join(", ");
    const cleanExp = input.currentStep.explanation.replace(/<[^>]+>/g, "");
    parts.push(
      `At Step ${input.currentStep.index + 1} / ${input.currentStep.totalSteps} (line ${input.currentStep.line} — ${input.currentStep.title}): ${cleanExp}${
        varsSummary ? ` Variables: ${varsSummary}.` : ""
      }`
    );
  }

  if (q.includes("complex") || q.includes("big o") || q.includes("time") || q.includes("space")) {
    if (input.analysis) {
      parts.push(
        `Complexity: Time ${input.analysis.complexity.time}, Space ${input.analysis.complexity.space}. ${input.analysis.complexity.explanation}`
      );
    }
  }

  if (q.includes("bug") || q.includes("error") || q.includes("issue") || q.includes("edge") || q.includes("fix")) {
    if (input.analysis?.suspectedIssues.length) {
      const top = input.analysis.suspectedIssues[0]!;
      parts.push(
        `Suspected issue${top.line ? ` on line ${top.line}` : ""} (${top.confidence} confidence): ${top.message} — ${top.reason}`
      );
    }
    if (input.analysis?.edgeCases.length) {
      parts.push(`Key edge cases: ${input.analysis.edgeCases.join("; ")}.`);
    }
  }

  if (parts.length === 0) {
    if (input.analysis) {
      parts.push(
        `${input.analysis.algorithmSummary} Time: ${input.analysis.complexity.time}, Space: ${input.analysis.complexity.space}.`
      );
      if (input.analysis.suspectedIssues.length > 0) {
        const first = input.analysis.suspectedIssues[0]!;
        parts.push(
          `Note${first.line ? ` (line ${first.line})` : ""}: ${first.message}.`
        );
      }
    } else {
      parts.push(
        `Inspecting your ${input.language} snippet (${input.code.split("\n").length} lines). Click Analyze or Generate to trace step-by-step values and complexity.`
      );
    }
  }

  return parts.join(" ");
}

export async function chatWithCoDeveloper(
  input: AssistantChatInput,
  deps: GeneratorDependencies = {}
): Promise<AssistantChatResult> {
  const maxLines = input.code.replace(/\r\n/g, "\n").split("\n").length;
  const env = deps.env ?? process.env;
  const fetchFn = deps.fetchFn ?? fetch;
  const detected = detectLlmProvider(env);

  const safeAnalysis = input.analysis
    ? AnalysisSchema.safeParse(input.analysis).data
    : undefined;

  if (detected) {
    const numberedCode = input.code
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((ln, idx) => `${idx + 1}: ${ln}`)
      .join("\n");
    const stepText = input.currentStep
      ? `\nCurrent Playback Step ${input.currentStep.index + 1}/${input.currentStep.totalSteps} (line ${input.currentStep.line}): ${input.currentStep.title} | vars=${JSON.stringify(input.currentStep.vars)}`
      : "";
    const analysisText = safeAnalysis
      ? `\nStatic Analysis: ${JSON.stringify(safeAnalysis)}`
      : "";
    const historyText = (input.history ?? [])
      .slice(-6)
      .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
      .join("\n");

    const userPrompt =
      `Language: ${input.language}\nCode:\n${numberedCode}` +
      `${analysisText}${stepText}` +
      (historyText ? `\nRecent Chat:\n${historyText}` : "") +
      `\nUSER QUESTION: ${input.question}`;

    try {
      const reply = await callConfiguredLlm(
        detected.provider,
        detected.apiKey,
        {
          systemPrompt: ASSISTANT_PROMPT,
          userPrompt,
          jsonMode: false,
        },
        env,
        fetchFn
      );
      const trimmed = reply.trim();
      if (trimmed) {
        return {
          reply: trimmed,
          mode: "llm",
          referencedLines: extractReferencedLines(trimmed, maxLines),
        };
      }
    } catch {
      // Fall back gracefully to grounded deterministic response
    }
  }

  const fallbackReply = buildDeterministicReply({ ...input, analysis: safeAnalysis });
  return {
    reply: fallbackReply,
    mode: "deterministic",
    referencedLines: extractReferencedLines(fallbackReply, maxLines),
  };
}
