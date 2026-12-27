export type RunStatus = 'ok' | 'compile_error' | 'runtime_error' | 'timeout' | 'memory';

export interface RunRequest {
  language: string;
  files: Record<string, string>;
  stdin?: string;
  time_limit_ms?: number;
  memory_mb?: number;
}

export interface RunResult {
  status: RunStatus;
  stdout: string;
  stderr: string;
  exit_code: number | null;
  time_ms: number;
  memory_kb: number | null;
  compile_output: string;
  truncated: boolean;
}

export interface LanguageSpec {
  label: string;
  version: string;
  image: string;
  ext: string;
  /** Extensions treated as compilable sources for the {sources} placeholder. */
  source_exts: string[];
  /** Default entry file name. */
  entry: string;
  /** Shell command (run via sh -c in /work). Null for interpreted languages. */
  compile: string | null;
  run: string;
  env?: Record<string, string>;
  /** Some toolchains need more memory than a student program (JVM, rustc, ghc). */
  min_memory_mb?: number;
  compile_timeout_ms?: number;
}

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}
