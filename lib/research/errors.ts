import type { SourceRecord } from "./models";

export const messages = {
  invalid_input: "Check the decision question, context and options.",
  missing_api_key: "Provide an API key to continue.",
  invalid_api_key: "The provider rejected the API key. Check it and try again.",
  provider_timeout: "The provider request timed out or was cancelled.",
  provider_unavailable: "The provider is unavailable. Try again later.",
  provider_rate_limited: "The provider's request limit was reached. Try again later.",
  invalid_provider_response: "The provider returned an unreadable response.",
  insufficient_evidence: "Fewer than five usable sources were found.",
};

export type ResearchErrorCode = keyof typeof messages;

export class ResearchError extends Error {
  constructor(
    readonly code: ResearchErrorCode,
    readonly sources: SourceRecord[] = [],
  ) {
    super(messages[code]);
    this.name = "ResearchError";
  }
}
