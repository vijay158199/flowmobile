import type { IconName } from "@/components/ui/icons";

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  description: string;
}

export const NAV: Record<string, NavItem> = {
  home: { href: "/", label: "Home", icon: "home", description: "Overview of your automations" },
  workflows: { href: "/workflows", label: "Workflows", icon: "workflows", description: "Create and manage workflows" },
  executions: { href: "/executions", label: "Executions", icon: "executions", description: "Run history and status" },
  agents: { href: "/agents", label: "AI Agents", icon: "agents", description: "Configured AI agents" },
  nodes: { href: "/nodes", label: "Node Library", icon: "nodes", description: "Every building block, by category" },
  integrations: { href: "/integrations", label: "Integrations", icon: "integrations", description: "Connected apps and services" },
  credentials: { href: "/credentials", label: "Credentials", icon: "credentials", description: "API keys and sign-ins, stored encrypted" },
  templates: { href: "/templates", label: "Templates", icon: "templates", description: "Ready-made workflows" },
  settings: { href: "/settings", label: "Settings", icon: "settings", description: "Theme, app install, account" },
};

/** Phone bottom bar: the four most-used screens plus More. */
export const BOTTOM_NAV = [NAV.home, NAV.workflows, NAV.executions, NAV.agents];
export const MORE_ITEMS = [NAV.integrations, NAV.credentials, NAV.templates, NAV.nodes, NAV.settings];

/** Desktop side rail: everything. */
export const RAIL_GROUPS: { title?: string; items: NavItem[] }[] = [
  { items: [NAV.home, NAV.workflows, NAV.executions] },
  { title: "Build", items: [NAV.agents, NAV.nodes, NAV.templates] },
  { title: "Connect", items: [NAV.integrations, NAV.credentials] },
  { items: [NAV.settings] },
];

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function isMoreActive(pathname: string) {
  return pathname === "/more" || MORE_ITEMS.some((i) => isActive(pathname, i.href));
}
