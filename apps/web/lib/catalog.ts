/**
 * Planned node and integration catalogue, shown by the Node Library and Integrations screens.
 * Phase 4 replaces this with the live registry from GET /api/node-types; until then each entry
 * states the phase that makes it usable, so nothing here pretends to work early.
 */
export type NodeCategory = "trigger" | "ai" | "data" | "logic" | "integration" | "output";

export interface CatalogNode {
  type: string;
  name: string;
  category: NodeCategory;
  description: string;
  phase: number;
  /** Connection handles. Triggers have no input; branching nodes have named outputs. */
  inputs: string[];
  outputs: string[];
}

// Outputs that differ from the default single "main" output.
const OUTPUTS: Record<string, string[]> = {
  "logic.if": ["true", "false"],
  "logic.switch": ["case1", "case2", "case3", "default"],
  "logic.loop": ["loop", "done"],
  "logic.filter": ["kept", "discarded"],
  "logic.error_handler": ["main", "error"],
  "data.data_validator": ["valid", "invalid"],
  "ai.classifier": ["category1", "category2", "other"],
  "output.webhook_response": [],
};

export const CATEGORY_LABELS: Record<NodeCategory, string> = {
  trigger: "Triggers",
  ai: "AI",
  data: "Data",
  logic: "Logic",
  integration: "Integrations",
  output: "Output",
};

const n = (category: NodeCategory, type: string, name: string, phase: number, description: string): CatalogNode => {
  const full = `${category}.${type}`;
  return {
    type: full,
    name,
    category,
    phase,
    description,
    inputs: category === "trigger" ? [] : ["main"],
    outputs: OUTPUTS[full] ?? ["main"],
  };
};

export const NODE_BY_TYPE: Record<string, CatalogNode> = {};

export const NODES: CatalogNode[] = [
  n("trigger", "manual", "Manual", 6, "Start a run by tapping Run."),
  n("trigger", "schedule", "Schedule", 6, "Run on a cron schedule or fixed interval."),
  n("trigger", "webhook", "Webhook", 6, "Run when a signed HTTP request arrives."),
  n("trigger", "file_upload", "File Upload", 7, "Run when a file is uploaded from your phone."),
  n("trigger", "email", "Email", 10, "Run when a matching email arrives (IMAP)."),

  n("ai", "agent", "AI Agent", 9, "Reason over a task with tools, memory and a knowledge base."),
  n("ai", "openai", "OpenAI", 8, "Prompt an OpenAI model, with optional structured output."),
  n("ai", "gemini", "Gemini", 8, "Prompt a Google Gemini model."),
  n("ai", "claude", "Claude", 8, "Prompt an Anthropic Claude model."),
  n("ai", "deepseek", "DeepSeek", 8, "Prompt a DeepSeek model."),
  n("ai", "ollama", "Ollama", 8, "Prompt a model on your own Ollama server."),
  n("ai", "classifier", "AI Classifier", 8, "Sort items into categories you define."),
  n("ai", "summarizer", "AI Summarizer", 8, "Condense long text into a summary."),
  n("ai", "image_understanding", "Image Understanding", 8, "Describe or extract data from images."),

  n("data", "excel_reader", "Excel Reader", 7, "Read rows from .xlsx sheets."),
  n("data", "excel_writer", "Excel Writer", 7, "Write rows to a new or existing .xlsx file."),
  n("data", "pdf_extractor", "PDF Extractor", 7, "Pull text and tables out of PDFs."),
  n("data", "ocr", "OCR", 7, "Read printed or handwritten text from images."),
  n("data", "csv_parser", "CSV Parser", 7, "Turn CSV into items, or items into CSV."),
  n("data", "json_parser", "JSON Parser", 7, "Parse, pick and reshape JSON."),
  n("data", "text_processor", "Text Processor", 7, "Split, join, replace and format text."),
  n("data", "data_validator", "Data Validator", 7, "Check items against rules and route failures."),

  n("logic", "if", "IF", 6, "Send items down a true or false branch."),
  n("logic", "switch", "Switch", 6, "Route items to one of several outputs."),
  n("logic", "merge", "Merge", 6, "Wait for branches and combine their items."),
  n("logic", "loop", "Loop", 6, "Process items in batches until done."),
  n("logic", "filter", "Filter", 6, "Keep only items that match a condition."),
  n("logic", "wait", "Wait", 6, "Pause for a duration or until a time."),
  n("logic", "error_handler", "Error Handler", 6, "Catch failures and decide what happens next."),

  n("integration", "http_request", "HTTP Request", 10, "Call any HTTP endpoint."),
  n("integration", "rest_api", "REST API", 10, "Call a REST API with saved auth and pagination."),
  n("integration", "whatsapp", "WhatsApp", 10, "Send and receive messages via the WhatsApp Cloud API."),
  n("integration", "telegram", "Telegram", 10, "Send and receive Telegram bot messages."),
  n("integration", "gmail", "Gmail", 10, "Read, send and label Gmail messages."),
  n("integration", "google_sheets", "Google Sheets", 10, "Read and write spreadsheet rows."),
  n("integration", "postgresql", "PostgreSQL", 10, "Query your own PostgreSQL database."),

  n("output", "excel_export", "Excel Export", 10, "Produce a downloadable .xlsx file."),
  n("output", "pdf_export", "PDF Export", 10, "Produce a downloadable PDF."),
  n("output", "email", "Email", 10, "Send an email via SMTP or Gmail."),
  n("output", "webhook_response", "Webhook Response", 10, "Reply to the request that started the run."),
  n("output", "file_storage", "File Storage", 10, "Save files to storage and return a link."),
];

for (const node of NODES) NODE_BY_TYPE[node.type] = node;

export const CATEGORY_COLORS: Record<NodeCategory, string> = {
  trigger: "#e0812b",
  ai: "#8b5cf6",
  data: "#0ea5a4",
  logic: "#3b82f6",
  integration: "#db2777",
  output: "#16a34a",
};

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
