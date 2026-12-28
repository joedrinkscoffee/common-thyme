import type { MetadataRoute } from "next";

/** Makes the home-screen app open full screen, without the browser's bars. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Common Thyme",
    short_name: "Common Thyme",
    description: "Chef plans your week of dinners so the groceries carry across nights.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#fff8ec",
    theme_color: "#fff8ec",
    // iPhones use apple-icon.png instead. The maskable one lets Android crop to its own shape.
    icons: [
      { src: "/app-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/app-icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/app-icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
