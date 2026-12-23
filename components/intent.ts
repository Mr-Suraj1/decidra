const replies = {
  hello: "Hey! I help with technical decisions like migrations, library choices and architecture. Try an example below for a brief with citations.",
  help: "I’m Decidra. Ask which technology to choose or whether to migrate, and I’ll search current sources and build a decision brief with citations.",
  teach: "I help with decisions like choosing between options or adopting a technology. I don’t teach topics. Try “Git vs GitHub for a small team?” or “Should we adopt Docker for our deployment?”",
};

const decision = /\b(vs|versus|or|should|migrat(?:e|ing|ion)|upgrad(?:e|ing)|choos(?:e|ing)|adopt(?:ion|ing)?|use|best|compare|switch|replace|tradeoffs?|alternatives?|better|worth)\b/;
const teaching = /\b(explain|teach|what (?:is|are)|how (?:does|do) .+ work|kya (?:hai|hota)|(?:sa?mjh|bat)a+o+|ke baa?re|tell me about)\b/;
const technology = /\b(git|github|docker|kubernetes|k8s|redis|memcached|next|node|postgres(?:ql)?|mysql|sqlite|sql|mongodb|pgvector|vector|langchain|langgraph|react|vue|angular|svelte|python|java|javascript|typescript|rust|golang|go|ruby|rails|php|django|fastapi|flask|spring|aws|azure|gcp|kafka|queue|graphql|rest|api|database|cache|scaling|linux|nginx|terraform|vercel|supabase|firebase|llms?|rag|ai|grpc|tailwind|vite|deno|bun|prisma|flutter|swift|cloud|cassandra|elasticsearch)\b/;

// Only intercept clear non-decisions. Never classify with a provider.
export function localReply(question: string) {
  const text = question.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  if (decision.test(text)) return;
  const simple = text.replace(/([a-z])\1+/g, "$1");
  if (/^(?:hey |hi |helo )?(who are you|what are you|what can you do|help(?: me)?|how does this work|what is decidra|how does decidra work)$/.test(simple)) return replies.help;
  if (teaching.test(text)) return replies.teach;
  if (/^(?:(?:hey|hi|helo|hola|namaste|god morning|god evening|god night|god bye|bye|godbye|thanks|thank you|ok|okay|col|nice|great|test|testing|ping|yo|sup|god job|there|decidra|bro|again|very much|so much)(?: |$))+$/.test(simple)) return replies.hello;
  if (technology.test(text) || /[?+#./\d]/.test(question) || /\b[A-Z]{2,}\b/.test(question)) return;
  if (text.split(" ").length <= 2) return replies.hello;
}
