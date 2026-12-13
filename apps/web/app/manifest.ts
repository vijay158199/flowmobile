import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "FlowMobile",
    short_name: "FlowMobile",
    description: "Build and run AI workflow automations from your phone.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    // Android builds the splash screen from name, background_color and the 512 px icon.
    background_color: "#5b4cf0",
    theme_color: "#5b4cf0",
    categories: ["productivity", "utilities", "business"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "My Workflows", url: "/workflows", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Executions", url: "/executions", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
