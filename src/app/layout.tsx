import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import "./globals.css";
import { ServiceWorker } from "@/components/pwa/service-worker";

const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});

const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Famfare",
  description: "The meal planner your whole family votes on.",
  applicationName: "Famfare",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48" },
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
    apple: "/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    title: "Famfare",
    statusBarStyle: "default",
  },
  openGraph: {
    title: "Famfare",
    description: "The meal planner your whole family votes on.",
    images: [{ url: "/og.png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#0E5A43",
  // Let the app draw behind the iPhone home indicator; layouts pad with safe-area insets
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${bricolage.variable} ${figtree.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
