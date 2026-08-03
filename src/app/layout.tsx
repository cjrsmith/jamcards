import type { Metadata } from "next";
import { Protest_Strike } from "next/font/google";
import { ConfirmationDialogProvider } from "@/components/ConfirmationDialogProvider";
import { NavigationLoadingProvider } from "@/components/NavigationLoadingProvider";
import { SiteHeader } from "@/components/SiteHeader";
import "./globals.css";

const protestStrike = Protest_Strike({
  display: "swap",
  subsets: ["latin"],
  variable: "--font-protest",
  weight: "400",
});

export const metadata: Metadata = {
  title: "JamCards",
  description: "Concoct a Jam. Draw constraints. Finish a small game.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={protestStrike.variable}>
      <body>
        <ConfirmationDialogProvider>
          <NavigationLoadingProvider>
            <SiteHeader />
            {children}
          </NavigationLoadingProvider>
        </ConfirmationDialogProvider>
      </body>
    </html>
  );
}
