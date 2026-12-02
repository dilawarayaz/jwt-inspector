import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "JWT Inspector — Decode Any JWT Token Instantly",
  description:
    "Paste any JSON Web Token and instantly see what's inside: header, payload, claims explained in plain English, live expiry countdown and security warnings. 100% client-side — your token never leaves your browser.",
  keywords: [
    "jwt decoder",
    "jwt inspector",
    "decode jwt",
    "json web token",
    "jwt expiry checker",
    "jwt debugger",
    "jwt claims",
  ],
  openGraph: {
    title: "JWT Inspector — See What's Inside Your Token",
    description:
      "Decode any JWT instantly: claims in plain English, live expiry countdown, security warnings. Free, no sign-up, nothing uploaded.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
