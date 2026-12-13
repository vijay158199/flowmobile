/**
 * Integration and template catalogue for the Integrations and Templates screens. Node types are
 * no longer listed here: they come from the server's registry (lib/nodes/registry.ts).
 */
export interface CatalogIntegration {
  name: string;
  group: "AI models" | "Messaging" | "Google" | "Data and APIs";
  credential: string;
  phase: number;
}

export const INTEGRATIONS: CatalogIntegration[] = [
  { name: "OpenAI", group: "AI models", credential: "API key", phase: 8 },
  { name: "Google Gemini", group: "AI models", credential: "API key", phase: 8 },
  { name: "Anthropic Claude", group: "AI models", credential: "API key", phase: 8 },
  { name: "DeepSeek", group: "AI models", credential: "API key", phase: 8 },
  { name: "Ollama", group: "AI models", credential: "Server URL", phase: 8 },
  { name: "WhatsApp Cloud API", group: "Messaging", credential: "Meta access token", phase: 10 },
  { name: "Telegram", group: "Messaging", credential: "Bot token", phase: 10 },
  { name: "Gmail", group: "Google", credential: "Google sign-in (OAuth)", phase: 10 },
  { name: "Google Sheets", group: "Google", credential: "Google sign-in (OAuth)", phase: 10 },
  { name: "PostgreSQL", group: "Data and APIs", credential: "Connection details", phase: 10 },
  { name: "HTTP / REST APIs", group: "Data and APIs", credential: "Header, bearer or basic auth", phase: 10 },
];

export const PLANNED_TEMPLATES = [
  "AI Excel Data Entry Agent",
  "Handwritten Image to Excel",
  "PDF Data Extraction",
  "WhatsApp Customer Support",
  "AI Research Assistant",
  "Email Automation",
  "Invoice Processing",
  "Stock Market News Research",
  "Multi-Agent AI System",
];
