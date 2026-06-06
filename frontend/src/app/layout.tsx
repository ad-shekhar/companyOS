import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CompanyOS | Enterprise AI Autonomous Execution",
  description: "Next-generation Enterprise AI Operating System executing workflows with closed-loop agentic runtime and human-in-the-loop policies.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      </head>
      <body className="antialiased text-slate-100 bg-[#030408] min-h-screen">
        {children}
      </body>
    </html>
  );
}
