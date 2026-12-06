import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Caveat, DM_Sans } from "next/font/google";
import "@/styles/globals.css";

const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage", display: "swap" });
const caveat = Caveat({ subsets: ["latin"], variable: "--font-caveat", display: "swap" });
const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dmsans", display: "swap" });

export const metadata: Metadata = {
  title: { default: "HYGEIA — Elevate Now", template: "%s · HYGEIA" },
  description: "A doodle-inspired personal health journal: diet plans, body measurements, medications, fitness and history.",
  robots: { index: false, follow: false },
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#fbf6ec",
  width: "device-width",
  initialScale: 1,
};

/** Root layout carries no health data — the journal's data is loaded in app/(journal)/layout.tsx,
 *  so routes outside that group (e.g. /login) never embed it. */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={`${bricolage.variable} ${caveat.variable} ${dmSans.variable}`}>
      <body>{children}</body>
    </html>
  );
}
