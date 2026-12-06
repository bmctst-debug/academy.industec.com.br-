import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Industec + Segura Academy", template: "%s · Industec + Segura Academy" },
  description: "Conhecimento que transforma. Capacitação que protege. Segurança que inspira.",
  icons: { icon: "/brand/favicon.svg" },
};

export const viewport: Viewport = { themeColor: "#003B73", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
