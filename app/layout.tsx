import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, DM_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-display',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-mono',
});

export const metadata: Metadata = {
  title: 'ApexDrop | Direct Hardware & Lifestyle Store',
  description:
    'Precision lifestyle electronics and daily carry hardware shipped direct from verified fulfillment hubs with tracked delivery and 30-day warranty.',
  openGraph: {
    title: 'ApexDrop | Direct Hardware & Lifestyle Store',
    description:
      'Precision lifestyle electronics and daily carry hardware shipped direct from verified fulfillment hubs with tracked delivery and 30-day warranty.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ApexDrop | Direct Hardware & Lifestyle Store',
    description:
      'Precision lifestyle electronics and daily carry hardware shipped direct from verified fulfillment hubs with tracked delivery and 30-day warranty.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${plusJakarta.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}>
      <body className="bg-zinc-950 text-zinc-100 font-sans antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
