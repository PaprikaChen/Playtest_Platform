import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Display: Nunito (heavy, rounded), the same face as the demo-day deck and Murmur, so the app and deck match.
// Body: Instrument Sans, neutral and readable at UI sizes.
// Self-hosted (src/app/fonts): next/font/google downloads at build time, which once failed a CI build.
const display = localFont({ src: "./fonts/Nunito-latin.woff2", weight: "200 1000", variable: "--font-display", display: "swap" });
const body = localFont({ src: "./fonts/InstrumentSans-latin.woff2", weight: "400 700", variable: "--font-body", display: "swap" });

export const metadata: Metadata = {
  title: "Playmur",
  description: "Hear what players murmur. Private browser playtests with timestamped feedback.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${display.variable} ${body.variable}`}>{children}</body>
    </html>
  );
}
