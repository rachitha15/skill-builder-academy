// Provider-neutral model interface, with one implementation. It uses plain fetch
// because every other edge function in this repo does.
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

export interface AnthropicOptions {
  apiKey: string;
  model: string;
  /** Null omits the parameter, for models that don't accept it. */
  effort: "low" | "medium" | "high" | null;
  fetch?: typeof fetch;
}

export function createAnthropicAdapter(options: AnthropicOptions): ModelAdapter {
  const doFetch = options.fetch ?? fetch;
  return {
    name: "anthropic",
    async complete({ system, user, schema, maxTokens, signal }) {
      let response: Response;
      let data: {
        stop_reason?: string;
        content?: { type?: string; text?: string }[];
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      try {
        response = await doFetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": options.apiKey,
            "anthropic-version": "2023-06-01",
          },
          body: JSON.stringify({
            model: options.model,
            max_tokens: maxTokens,
            system,
            messages: [{ role: "user", content: user }],
            output_config: {
              ...(options.effort ? { effort: options.effort } : {}),
              format: { type: "json_schema", schema },
            },
          }),
          signal,
        });
        if (!response.ok) {
          await response.body?.cancel();
          if (response.status === 429) throw new ModelError("rate_limited");
          throw new ModelError(response.status >= 500 ? "upstream" : "rejected");
        }
        data = await response.json();
      } catch (error) {
        if (error instanceof ModelError) throw error;
        throw new ModelError(signal.aborted ? "timeout" : "upstream");
      }
      // Unusable answers are still billed, so their usage goes to the log too.
      const usage = { inputTokens: data.usage?.input_tokens ?? 0, outputTokens: data.usage?.output_tokens ?? 0 };
      if (data.stop_reason === "refusal") throw new ModelError("refusal", usage);
      if (data.stop_reason === "max_tokens") throw new ModelError("truncated", usage);
      if (data.stop_reason !== "end_turn") throw new ModelError("invalid_json", usage);
      const text = (data.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
      try {
        return { json: JSON.parse(text), ...usage };
      } catch {
        throw new ModelError("invalid_json", usage);
      }
    },
  };
}
