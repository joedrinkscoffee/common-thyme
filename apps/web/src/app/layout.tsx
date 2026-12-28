import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next, Bagel_Fat_One } from "next/font/google";
import { FreshOnReturn } from "@/components/fresh-on-return";
import "./globals.css";

// Bagel Fat One is the wordmark face only (the app name and Chef's name).
const bagel = Bagel_Fat_One({
  variable: "--font-bagel",
  subsets: ["latin"],
  weight: "400",
});

// Everything else, headings included: built for legibility, which matters on a phone in a store aisle.
const atkinson = Atkinson_Hyperlegible_Next({
  variable: "--font-atkinson",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Common Thyme",
  description: "Chef plans your week of dinners so the groceries carry across nights.",
  // On an iPhone home screen: the name under the icon, and opening full screen (see also manifest.ts).
  // Keep the "default" status bar. "black-translucent" draws the page under the clock, and several
  // iOS versions get that wrong (WebKit bugs 301994 and 313800).
  appleWebApp: { capable: true, title: "Common Thyme", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#fff8ec",
  // Lets the page reach the screen edges; the safe-area padding in globals.css keeps content clear of them.
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${bagel.variable} ${atkinson.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-cream text-ink">
        {children}
        <FreshOnReturn />
      </body>
    </html>
  );
}
