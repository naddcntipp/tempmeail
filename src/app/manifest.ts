import type { MetadataRoute } from "next";
import { SITE_DESC, SITE_NAME } from "@/lib/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${SITE_NAME} — Email sementara`, short_name: SITE_NAME, description: SITE_DESC,
    start_url: "/", display: "standalone", background_color: "#e8f1fb", theme_color: "#0ea5e9", lang: "id",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
