import type { Metadata, Viewport } from "next";
import "./style.css";
import "./app.css";

export const metadata: Metadata = {
  title: { default: "ITE 11 Final Term Study Guide", template: "%s · ITE 11" },
  description: "ITE 11 final-term study guide for Topics 5–8, with a timed final mock exam.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
