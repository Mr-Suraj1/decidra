// Live q05 and q09. Keep the original wording and first three distinct reason citations.
export const [library, adoption] = [
  {
    "question": "LangChain vs LangGraph for a production agent?",
    "recommendation": "Start with LangGraph or use LangChain integrations inside a LangGraph control layer for production agents, as production agents typically require loops, conditional routing, branching, and durable state management.",
    "confidence": "high",
    "citations": [
      {
        "id": "S2",
        "title": "LangGraph vs LangChain 2026: Production Agent Comparison",
        "url": "https://itsourcecode.com/ai-framework/langgraph-vs-langchain-2026"
      },
      {
        "id": "S3",
        "title": "LangChain vs LangGraph: Which for Enterprise AI Agents?",
        "url": "https://jedify.com/langchain-vs-langgraph"
      },
      {
        "id": "S1",
        "title": "LangChain vs LangGraph for Agents?",
        "url": "https://dhairyasenjaliya.com/faq/langchain-vs-langgraph"
      }
    ]
  },
  {
    "question": "Should a small SaaS use PostgreSQL with pgvector instead of a separate vector store?",
    "recommendation": "Use PostgreSQL with pgvector instead of a separate vector store for a small SaaS.",
    "confidence": "high",
    "citations": [
      {
        "id": "S1",
        "title": "pgvector vs. Dedicated Vector Databases: Choosing for SaaS Scale — Innopulse Consulting",
        "url": "https://innopulse.io/insights/vector-database-pgvector"
      },
      {
        "id": "S7",
        "title": "PostgreSQL vs MongoDB for SaaS 2025",
        "url": "https://www.speedmvps.co.uk/compare/postgresql-vs-mongodb-for-saas"
      },
      {
        "id": "S8",
        "title": "Production RAG Built with pgvector: A Design That Consolidates into PostgreSQL Without Adding a Dedicated Vector DB (HNSW, Hybrid Search, Idempotent Ingest) | Tomoda Hinata — SaaS/DX",
        "url": "https://tomodahinata.com/en/blog/pgvector-postgres-production-rag-hybrid-search"
      }
    ]
  }
];
