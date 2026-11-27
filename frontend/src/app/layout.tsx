import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LIFE-SPAN | Pathology Lab Visit & Executive Follow-Up Hub",
  description:
    "LIFE-SPAN pathology lab portal to track customer visits, actions taken at reception, and executive feedback & preventive package marketing calls.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-[#f4f6fb] text-slate-900 antialiased transition-colors dark:bg-slate-950 dark:text-slate-100">
        {children}
      </body>
    </html>
  );
}
