import type { Metadata, Viewport } from "next";
import { Fraunces, Source_Sans_3 } from "next/font/google";
import { AppShell } from "@/components/AppShell";
import { Providers } from "@/components/Providers";
import { TrafficBeacon } from "@/components/TrafficBeacon";
import "./globals.css";

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
});

const sourceSans = Source_Sans_3({
  variable: "--font-source",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "LUXSIM — Lighting design assist",
  applicationName: "LUXSIM",
  description:
    "Import IES/LDT, place luminaires in a room, calculate lux/UGR in the browser, export PDF and a verification pack.",
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: "LUXSIM",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#141e26",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${fraunces.variable} ${sourceSans.variable} h-full`}>
      <body
        className="min-h-full flex flex-col"
        style={
          {
            ["--font-display" as string]: "var(--font-fraunces), Georgia, serif",
            ["--font-body" as string]: "var(--font-source), 'Segoe UI', sans-serif",
          } as React.CSSProperties
        }
      >
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var s=localStorage.getItem("luxsim-guide-lang");var lang;if(s==="zh"||s==="en")lang=s;else lang=((navigator.language||"").toLowerCase().indexOf("zh")===0)?"zh":"en";document.documentElement.lang=lang==="zh"?"zh-Hant":"en";}catch(e){}})();`,
          }}
        />
        <Providers>
          <TrafficBeacon />
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
