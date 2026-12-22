// Only the server imports this module. Only a boolean crosses the React boundary.
export function demoKeys() {
  if (process.env.VERCEL_ENV !== "production" || process.env.NODE_ENV !== "production") return;
  const gemini = process.env.GEMINI_API_KEY?.trim();
  const tavily = process.env.TAVILY_API_KEY?.trim();
  if (gemini && tavily) return { gemini, tavily };
}

export function localEnabled() {
  return process.env.NODE_ENV === "development" && !process.env.VERCEL &&
    process.env.DECIDRA_LOCAL_KEYS === "1" &&
    !!process.env.GEMINI_API_KEY?.trim() && !!process.env.TAVILY_API_KEY?.trim();
}
