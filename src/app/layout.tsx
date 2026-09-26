import type { Metadata } from "next";
import {Plus_Jakarta_Sans, DM_Sans} from "next/font/google";
import "./globals.css";
import { StaffSessionWatcher } from "@/components/StaffSessionWatcher";


const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta-sans",
  subsets: ["latin"],
});

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "NVUnity",
  description: "HOA Management System for Northview 2 Community",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${dmSans.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <StaffSessionWatcher />
        {children}
      </body>
    </html>
  );
}
