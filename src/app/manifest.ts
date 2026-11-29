import type { MetadataRoute } from "next";

/** Official dark CAD / phone-review chrome. */
export const WEB_APP_THEME_COLOR = "#141e26";

/**
 * Web app manifest for adding LUXSIM to the Home Screen.
 * scope and start_url are the site root so official view-only links
 * (`/view/[token]`) stay inside the installed app.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LUXSIM",
    short_name: "LUXSIM",
    description:
      "Lighting design assist — import IES/LDT, place luminaires, calculate lux/UGR, and export a Full PDF.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: WEB_APP_THEME_COLOR,
    theme_color: WEB_APP_THEME_COLOR,
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-192-maskable.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/icon-512-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

/** True when a path is inside the official web-app scope (site root). */
export function isPathInWebAppScope(pathname: string, scope = "/"): boolean {
  const path = pathname.startsWith("/") ? pathname : `/${pathname}`;
  const normalized = scope.endsWith("/") ? scope : `${scope}/`;
  if (normalized === "/") return path.startsWith("/");
  return path === scope || path.startsWith(normalized);
}
