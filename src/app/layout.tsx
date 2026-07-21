import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "JamCards",
  description: "Draw constraints. Make a small game. Finish it.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

