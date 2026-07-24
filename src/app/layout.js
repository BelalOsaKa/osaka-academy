import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import WhatsAppButton from "@/components/WhatsAppButton";
import { ThemeProvider } from "@/app/context/ThemeContext";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  title: "OsaKa Academy",
  description: "منصة تعليمية شاملة لطور مهاراتك وانطلق نحو مستقبلك",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="ar"
      dir="ltr"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">
        <ThemeProvider>
          {children}
          {/* زر الواتساب العائم */}
          <WhatsAppButton />
        </ThemeProvider>
      </body>
    </html>
  );
}