// Provider-neutral model interface, with two implementations. Both use plain fetch,
// like every other edge function in this repo. Neither retries.
import type { Provider } from "./contract.ts";

export interface ModelRequest {
  system: string;
  user: string;
  schema: Record<string, unknown>;
  maxTokens: number;
  signal: AbortSignal;
}
export interface ModelResult {
  json: unknown;
  inputTokens: number;
  outputTokens: number;
}
export interface ModelAdapter {
  readonly name: string;
  complete(request: ModelRequest): Promise<ModelResult>;
}

export type ModelFailure = "rate_limited" | "timeout" | "upstream" | "rejected" | "refusal" | "truncated" | "invalid_json";
/** Carries a stable code only. Provider error bodies are dropped on purpose. */
export class ModelError extends Error {
  constructor(readonly kind: ModelFailure, readonly usage: { inputTokens: number; outputTokens: number } = { inputTokens: 0, outputTokens: 0 }) {
    super(kind);
    this.name = "ModelError";
  }
}

export interface AdapterOptions {
  apiKey: string;
  model: string;
  /** Null omits the parameter, for models that don't accept it. */
  effort: "low" | "medium" | "high" | null;
  fetch?: typeof fetch;
}

/** Sends the request once and turns every failure into a stable code. */
async function postJson<T>(doFetch: typeof fetch, url: string, headers: Record<string, string>, body: unknown, signal: AbortSignal): Promise<T> {
  try {
    const response = await doFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal,
    });
    if (!response.ok) {
      await response.body?.cancel();
      if (response.status === 429) throw new ModelError("rate_limited");
      throw new ModelError(response.status >= 500 ? "upstream" : "rejected");
    }
    return await response.json();
  } catch (error) {
    if (error instanceof ModelError) throw error;
    throw new ModelError(signal.aborted ? "timeout" : "upstream");
  }
}
function parse(text: string, usage: { inputTokens: number; outputTokens: number }): ModelResult {
  try {
    return { json: JSON.parse(text), ...usage };
  } catch {
    throw new ModelError("invalid_json", usage);
  }
}

export function createAdapter(provider: Provider, options: AdapterOptions): ModelAdapter {
  return provider === "groq" ? createGroqAdapter(options) : createAnthropicAdapter(options);
}

/** Groq's OpenAI-style chat completions. Field names checked against groq-sdk 1.6.0. */
export function createGroqAdapter(options: AdapterOptions): ModelAdapter {
  const doFetch = options.fetch ?? fetch;
  return {
    name: "groq",
    async complete({ system, user, schema, maxTokens, signal }) {
      const data = await postJson<{
        choices?: { finish_reason?: string; message?: { content?: string | null } }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      }>(doFetch, "https://api.groq.com/openai/v1/chat/completions", { Authorization: `Bearer ${options.apiKey}` }, {
        model: options.model,
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
        max_completion_tokens: maxTokens,
        include_reasoning: false,
        ...(options.effort ? { reasoning_effort: options.effort } : {}),
        response_format: { type: "json_schema", json_schema: { name: "email_style", strict: true, schema } },
      }, signal);
      const usage = { inputTokens: data?.usage?.prompt_tokens ?? 0, outputTokens: data?.usage?.completion_tokens ?? 0 };
      const choice = data?.choices?.[0];
      if (choice?.finish_reason === "length") throw new ModelError("truncated", usage);
      if (choice?.finish_reason !== "stop" || !choice.message?.content) throw new ModelError("invalid_json", usage);
      return parse(choice.message.content, usage);
    },
  };
}

export function createAnthropicAdapter(options: AdapterOptions): ModelAdapter {
  const doFetch = options.fetch ?? fetch;
  return {
    name: "anthropic",
    async complete({ system, user, schema, maxTokens, signal }) {
      const data = await postJson<{
        stop_reason?: string;
        content?: { type?: string; text?: string }[];
        usage?: { input_tokens?: number; output_tokens?: number };
      }>(doFetch, "https://api.anthropic.com/v1/messages", { "x-api-key": options.apiKey, "anthropic-version": "2023-06-01" }, {
        model: options.model,
        max_tokens: maxTokens,
        system,
        messages: [{ role: "user", content: user }],
        output_config: { ...(options.effort ? { effort: options.effort } : {}), format: { type: "json_schema", schema } },
      }, signal);
      // Unusable answers are still billed, so their usage goes to the log too.
      const usage = { inputTokens: data?.usage?.input_tokens ?? 0, outputTokens: data?.usage?.output_tokens ?? 0 };
      if (data?.stop_reason === "refusal") throw new ModelError("refusal", usage);
      if (data?.stop_reason === "max_tokens") throw new ModelError("truncated", usage);
      if (data?.stop_reason !== "end_turn") throw new ModelError("invalid_json", usage);
      const text = (data.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
      return parse(text, usage);
    },
  };
}
