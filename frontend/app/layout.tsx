import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Peoplewise | Recruitment workspace",
  description: "Explainable, human reviewed applicant matching.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
