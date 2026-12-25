// Shared spending limits. Serverless instances don't share memory, so the count
// lives in Postgres behind one atomic function (see the migration
// 20261225_create_reply_test_limits.sql). Any doubt means "no".
export type LimitDecision = { allowed: true } | { allowed: false; reason: "daily" | "session" | "ip" | "unavailable" };

export interface LiveCallLimiter {
  /** Reserves one provider attempt. Called before every attempt, repairs included. */
  reserve(input: { exerciseId: string; clientHash: string }): Promise<LimitDecision>;
}

export interface SupabaseLimiterOptions {
  supabaseUrl: string;
  serviceRoleKey: string;
  dailyLimit: number;
  sessionLimit: number;
  ipHourlyLimit: number;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

export function createSupabaseLimiter(options: SupabaseLimiterOptions): LiveCallLimiter {
  const doFetch = options.fetch ?? fetch;
  return {
    async reserve({ exerciseId, clientHash }) {
      try {
        const response = await doFetch(`${options.supabaseUrl}/rest/v1/rpc/reply_test_reserve_call`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: options.serviceRoleKey,
            Authorization: `Bearer ${options.serviceRoleKey}`,
          },
          body: JSON.stringify({
            p_exercise_id: exerciseId,
            p_client_hash: clientHash,
            p_daily_limit: options.dailyLimit,
            p_session_limit: options.sessionLimit,
            p_ip_limit: options.ipHourlyLimit,
          }),
          signal: AbortSignal.timeout(options.timeoutMs ?? 3_000),
        });
        if (!response.ok) return { allowed: false, reason: "unavailable" };
        const verdict: unknown = await response.json();
        if (verdict === "ok") return { allowed: true };
        if (verdict === "daily" || verdict === "session" || verdict === "ip") return { allowed: false, reason: verdict };
        return { allowed: false, reason: "unavailable" };
      } catch {
        return { allowed: false, reason: "unavailable" };
      }
    },
  };
}
