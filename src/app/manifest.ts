import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CiteFlow",
    short_name: "CiteFlow",
    description:
      "An intelligent AI workspace for cited answers, live tools, and persistent memory.",
    start_url: "/",
    display: "standalone",
    background_color: "#212121",
    theme_color: "#212121",
    orientation: "portrait-primary",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
