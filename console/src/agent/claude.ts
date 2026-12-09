import "server-only";
import Anthropic from "@anthropic-ai/sdk";

/**
 * The model half of the hybrid agent. Code computes every number and runs every
 * check; Claude only writes: the scan report in ClaimRunner's voice and both
 * sides of the negotiation. Without credentials the console still runs; these
 * features say they need Claude.
 */
export const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";

export function claudeAvailable() {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.AGENT_USE_CLAUDE === "1");
}

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic());

export class ClaudeError extends Error {}

export async function ask(opts: {
  system: string;
  messages: Anthropic.Beta.BetaMessageParam[];
  effort: "low" | "medium" | "high";
  maxTokens: number;
}): Promise<{ text: string; model: string }> {
  if (!claudeAvailable()) throw new ClaudeError("Claude is not connected. Add ANTHROPIC_API_KEY to console/.env.local and restart.");
  try {
    const stream = getClient().beta.messages.stream({
      model: MODEL,
      max_tokens: opts.maxTokens,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: opts.effort },
      system: opts.system,
      messages: opts.messages,
    });
    const msg = await stream.finalMessage();
    if (msg.stop_reason === "refusal") throw new ClaudeError("Claude declined this request. Nothing was recorded.");
    const text = msg.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();
    if (!text) throw new ClaudeError(msg.stop_reason === "max_tokens" ? "Claude ran out of room before answering. Try again." : "Claude returned no text.");
    return { text, model: msg.model };
  } catch (e) {
    if (e instanceof ClaudeError) throw e;
    if (e instanceof Anthropic.AuthenticationError) throw new ClaudeError("Claude rejected the credentials. Check ANTHROPIC_API_KEY in console/.env.local.");
    if (e instanceof Anthropic.RateLimitError) throw new ClaudeError("Claude is rate limited right now. Try again in a minute.");
    if (e instanceof Anthropic.APIError) throw new ClaudeError(`Claude API error ${e.status ?? ""}: ${e.message}`.trim());
    throw new ClaudeError(e instanceof Error ? e.message : "Could not reach Claude.");
  }
}
