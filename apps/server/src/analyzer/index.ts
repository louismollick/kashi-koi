import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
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

/** Shared by both analyzers. Effort maps to `--effort` for Claude and `model_reasoning_effort` for Codex. */
type AnalyzerOptions = {
  model?: string;
  effort?: string;
  breakdownEffort?: string;
  command?: string;
  timeoutMs?: number;
  breakdownTimeoutMs?: number;
};

/** The analyzer named by KASHI_PROVIDER (`codex` by default). Used for both analyses and breakdowns. */
export function createAnalyzer(provider = process.env.KASHI_PROVIDER || 'codex'): Analyzer & BreakdownAnalyzer {
  if (provider === 'codex') return new CodexAnalyzer();
  if (provider === 'claude') return new ClaudeAnalyzer();
  throw new Error(`KASHI_PROVIDER must be one of codex, claude, got ${provider}`);
}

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

  constructor(options: AnalyzerOptions = {}) {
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

/**
 * Runs `codex exec` on the CODEX_HOME login, one process per request, in a fresh empty directory.
 * Callers sanitize failure messages before logging or storing them.
 */
export class CodexAnalyzer implements Analyzer, BreakdownAnalyzer {
  readonly model: string;
  private readonly effort: string;
  private readonly breakdownEffort: string;
  private readonly command: string;
  private readonly timeoutMs: number;
  private readonly breakdownTimeoutMs: number;

  constructor(options: AnalyzerOptions = {}) {
    this.model = options.model ?? process.env.KASHI_MODEL ?? 'gpt-6.1-sol';
    this.effort = options.effort ?? process.env.KASHI_EFFORT ?? 'medium';
    this.breakdownEffort = options.breakdownEffort ?? process.env.KASHI_BREAKDOWN_EFFORT ?? 'low';
    this.command = options.command ?? 'codex';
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

  /** Execute either structured prompt with its own schema and reasoning effort. */
  private async run(prompt: string, schema: object, effort: string, timeoutMs: number): Promise<unknown> {
    const dir = await mkdtemp(join(tmpdir(), 'kashi-codex-'));
    try {
      const cwd = join(dir, 'work');
      const schemaPath = join(dir, 'schema.json');
      const outPath = join(dir, 'out.json');
      await mkdir(cwd);
      await writeFile(schemaPath, JSON.stringify(schema));

      const args = this.args(schemaPath, outPath, effort);
      const run = await runProcess(this.command, args, cwd, prompt, timeoutMs, codexEnv());
      if (run.timedOut) throw new Error(`Codex timed out after ${timeoutMs / 1000}s`);
      if (run.code !== 0) throw codexFailure(run.stdout, run.stderr, `exit ${run.signal ?? run.code}`);

      const answer = await readFile(outPath, 'utf8').catch(() => '');
      if (!answer.trim()) throw codexFailure(run.stdout, run.stderr, 'no answer');
      try {
        return JSON.parse(answer);
      } catch {
        throw new Error('Codex answer was not valid JSON');
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  private args(schemaPath: string, outPath: string, effort: string) {
    return [
      'exec',
      '-',
      '--json',
      '--output-schema',
      schemaPath,
      '-o',
      outPath,
      '--ephemeral',
      '--skip-git-repo-check',
      '--sandbox',
      'read-only',
      // Host config, MCP servers, exec rules and ChatGPT connectors stay out of analyses.
      '--ignore-user-config',
      '--ignore-rules',
      '--disable',
      'apps',
      '--disable',
      'plugins',
      '-m',
      this.model,
      '-c',
      `model_reasoning_effort=${JSON.stringify(effort)}`,
      '-c',
      'approval_policy="never"',
      '-c',
      'forced_login_method="chatgpt"',
      '-c',
      'features.shell_tool=false',
      '-c',
      'web_search="disabled"',
    ];
  }
}

// Wording from Claude Code and Codex results, for example "You've hit your limit · resets 5pm".
const usageLimit = /usage[ _]limit|rate[ _]limit|hit your limit|too many requests|\b429\b|quota/i;
const japanese = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]+/gu;

/** Classify a failed Claude run from its result (`result` text, `api_error_status`), falling back to stderr. */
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

/** Only what Codex needs to find its login and certificates: no admin token, Navidrome or Claude credentials. */
function codexEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const keep = [
    'PATH',
    'HOME',
    'CODEX_HOME',
    'TMPDIR',
    'LANG',
    'SSL_CERT_FILE',
    'SSL_CERT_DIR',
    'CODEX_CA_CERTIFICATE',
  ];
  return Object.fromEntries(keep.flatMap((name) => (env[name] === undefined ? [] : [[name, env[name]]])));
}

/** Classify a failed Codex run from its JSONL events (`turn.failed`, `error`), falling back to stderr. */
export function codexFailure(stdout: string, stderr: string, reason: string): Error {
  const messages = eventMessages(stdout);
  const stderrLine = stderr.trim().split('\n').at(-1)?.trim();
  if (stderrLine) messages.push(stderrLine);
  const message = (messages[0] ?? 'no error message').replace(japanese, '…').slice(0, 300);
  if (messages.some((text) => usageLimit.test(text))) return new UsageLimitError(message);
  return new Error(`Codex failed (${reason}): ${message}`);
}

/** Codex failure messages, the turn's own failure first, then the last stream error. */
function eventMessages(stdout: string) {
  const failed: string[] = [];
  const errors: string[] = [];
  for (const line of stdout.split('\n')) {
    let event: unknown;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if (!isRecord(event)) continue;
    if (event.type === 'turn.failed' && isRecord(event.error) && typeof event.error.message === 'string')
      failed.push(event.error.message);
    if (event.type === 'error' && typeof event.message === 'string') errors.push(event.message);
  }
  return [...failed, ...errors.reverse()];
}

/** Keep bounded failure details while removing source lines and Japanese text. */
export function errorMessage(error: unknown, lines: string[]) {
  if (!(error instanceof Error)) return 'Unknown analyzer error';
  let message = error.message;
  for (const line of lines) message = message.split(line).join('…');
  return message.replace(japanese, '…').slice(0, 400);
}

/** Claude prints one JSON result object; anything else (a crash, a usage error) is not a result. */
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
function runProcess(
  command: string,
  args: string[],
  cwd: string,
  stdin: string,
  timeoutMs: number,
  env: NodeJS.ProcessEnv = process.env,
) {
  return new Promise<Run>((resolve, reject) => {
    const child = spawn(command, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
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
      reject(new Error(`Could not start ${command}: ${error.message}`));
    });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      resolve({ code, signal, stdout, stderr, timedOut });
    });
    child.stdin.end(stdin);
  });
}
