import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { songAnalysisDraftJsonSchema } from '@kashi-koi/shared/analysis';
import { breakdownDraftJsonSchema } from '@kashi-koi/shared/breakdown';
import { buildBreakdownPrompt, type BreakdownInput } from './breakdown-prompt.ts';
import { buildPrompt } from './prompt.ts';

export type AnalyzerInput = { title: string; artist?: string; lines: string[]; feedback?: string[] };

/** Produces an unvalidated song analysis draft. Callers check it with `validateAnalysis`. */
export type Analyzer = { model: string; analyze(input: AnalyzerInput): Promise<unknown> };

export type BreakdownAnalyzer = { model: string; breakdown(input: BreakdownInput): Promise<unknown> };
export type { BreakdownInput } from './breakdown-prompt.ts';

/** The subscription hit a usage or rate limit. Retry later rather than failing the job. */
export class UsageLimitError extends Error {
  name = 'UsageLimitError';
}

type ClaudeOptions = {
  model?: string;
  effort?: string;
  breakdownEffort?: string;
  command?: string;
  timeoutMs?: number;
  breakdownTimeoutMs?: number;
};

/** Replaces Claude Code's coding-agent system prompt; the task itself is in the user prompt. */
const systemPrompt = 'You analyse Japanese song lyrics. Answer only through the structured output.';

/**
 * Runs `claude -p` on the CLAUDE_CODE_OAUTH_TOKEN login (or the host's own login), one process per
 * request, in a fresh empty directory. Callers sanitize failure messages before logging or storing them.
 */
export class ClaudeAnalyzer implements Analyzer, BreakdownAnalyzer {
  readonly model: string;
  private readonly effort: string;
  private readonly breakdownEffort: string;
  private readonly command: string;
  private readonly timeoutMs: number;
  private readonly breakdownTimeoutMs: number;

  constructor(options: ClaudeOptions = {}) {
    this.model = options.model ?? process.env.KASHI_MODEL ?? 'claude-opus-5-5';
    this.effort = options.effort ?? process.env.KASHI_EFFORT ?? 'medium';
    this.breakdownEffort = options.breakdownEffort ?? process.env.KASHI_BREAKDOWN_EFFORT ?? 'low';
    this.command = options.command ?? 'claude';
    this.timeoutMs = options.timeoutMs ?? 5 * 60_000;
    this.breakdownTimeoutMs = options.breakdownTimeoutMs ?? 60_000;
  }

  analyze(input: AnalyzerInput): Promise<unknown> {
    return this.run(buildPrompt(input), songAnalysisDraftJsonSchema, this.effort, this.timeoutMs);
  }

  breakdown(input: BreakdownInput): Promise<unknown> {
    return this.run(
      buildBreakdownPrompt(input),
      breakdownDraftJsonSchema,
      this.breakdownEffort,
      this.breakdownTimeoutMs,
    );
  }

  /** Execute either structured prompt with its own schema and effort. */
  private async run(prompt: string, schema: object, effort: string, timeoutMs: number): Promise<unknown> {
    const dir = await mkdtemp(join(tmpdir(), 'kashi-claude-'));
    try {
      const run = await runProcess(this.command, this.args(schema, effort), dir, prompt, timeoutMs);
      if (run.timedOut) throw new Error(`Claude timed out after ${timeoutMs / 1000}s`);
      const result = parseResult(run.stdout);
      if (run.code !== 0 || !result || result.is_error === true)
        // Some CLI errors (a bad flag or schema) print plain text to stdout, so it backs up stderr.
        throw claudeFailure(
          result,
          result ? run.stderr : `${run.stdout}\n${run.stderr}`,
          `exit ${run.signal ?? run.code}`,
        );
      if (!isRecord(result.structured_output)) throw claudeFailure(result, run.stderr, 'no answer');
      return result.structured_output;
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  private args(schema: object, effort: string) {
    // The CLI's validator does not resolve the draft 2020-12 meta-schema URI, so `$schema` is dropped.
    const { $schema: _, ...jsonSchema } = schema as Record<string, unknown>;
    return [
      '-p',
      '--output-format',
      'json',
      '--json-schema',
      JSON.stringify(jsonSchema),
      '--model',
      this.model,
      '--effort',
      effort,
      '--system-prompt',
      systemPrompt,
      // No tools, no saved session, and none of the host's CLAUDE.md, skills, plugins, hooks or MCP servers.
      '--tools',
      '',
      '--no-session-persistence',
      '--safe-mode',
      '--strict-mcp-config',
    ];
  }
}

// Wording from Claude Code results, for example "You've hit your limit · resets 5pm".
const usageLimit = /usage[ _]limit|rate[ _]limit|hit your limit|too many requests|\b429\b|quota/i;
const japanese = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]+/gu;

/** Classify a failed run from its result (`result` text, `api_error_status`), falling back to stderr. */
export function claudeFailure(result: Record<string, unknown> | undefined, stderr: string, reason: string): Error {
  const messages: string[] = [];
  if (typeof result?.result === 'string' && result.result.trim()) messages.push(result.result.trim());
  else if (typeof result?.subtype === 'string' && result.subtype !== 'success') messages.push(result.subtype);
  const stderrLine = stderr.trim().split('\n').at(-1)?.trim();
  if (stderrLine) messages.push(stderrLine);
  const message = (messages[0] ?? 'no error message').replace(japanese, '…').slice(0, 300);
  // A successful run's `result` is model prose, which must not be read as a limit.
  const prose = result?.is_error === false && typeof result.result === 'string' ? result.result.trim() : undefined;
  if (result?.api_error_status === 429 || messages.some((text) => text !== prose && usageLimit.test(text)))
    return new UsageLimitError(message);
  return new Error(`Claude failed (${reason}): ${message}`);
}

/** Keep bounded failure details while removing source lines and Japanese text. */
export function errorMessage(error: unknown, lines: string[]) {
  if (!(error instanceof Error)) return 'Unknown analyzer error';
  let message = error.message;
  for (const line of lines) message = message.split(line).join('…');
  return message.replace(japanese, '…').slice(0, 400);
}

/** The CLI prints one JSON result object; anything else (a crash, a usage error) is not a result. */
function parseResult(stdout: string): Record<string, unknown> | undefined {
  try {
    const result: unknown = JSON.parse(stdout);
    return isRecord(result) ? result : undefined;
  } catch {
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

type Run = { code: number | null; signal: NodeJS.Signals | null; stdout: string; stderr: string; timedOut: boolean };

/** Spawn without a shell, write the prompt to stdin and kill the process at the timeout. */
function runProcess(command: string, args: string[], cwd: string, stdin: string, timeoutMs: number) {
  return new Promise<Run>((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
      stderr += chunk;
    });
    // A process that exits before reading stdin reports its own failure on close.
    child.stdin.on('error', () => {});
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(new Error(`Could not start Claude: ${error.message}`));
    });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      resolve({ code, signal, stdout, stderr, timedOut });
    });
    child.stdin.end(stdin);
  });
}
