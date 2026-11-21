import type { Metadata } from "next";
import "./globals.css";
import "./ux.css";
import "./coach-workspace.css";
import "./evolution-workspace.css";
export const metadata: Metadata = {
  title: "SoloQ Lab — Tu espacio de mejora",
  description:
    "Entrena con intención. Explora tus partidas de League of Legends, revisa decisiones y construye un plan junto a tu coach de IA.",
  icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
