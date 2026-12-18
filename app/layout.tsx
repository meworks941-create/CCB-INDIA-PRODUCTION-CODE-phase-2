import { Analytics } from '@vercel/analytics/next'
import { GeistSans as geistSans } from 'geist/font/sans'
import { GeistMono as geistMono } from 'geist/font/mono'
import type { Metadata, Viewport } from 'next'
import './globals.css'
import './studio.css'
import './workspace.css'
import {appearanceBoot} from '@/lib/foundation/appearance'
import {AppearanceSync} from '@/components/ccb/appearance'

export const metadata: Metadata = {
  title: 'CCB India | Creator & Brand Intelligence',
  description: 'A connected creator economy workspace for analytics, content planning and brand collaborations.',
  applicationName: 'CCB India',
  generator: 'v0.app',
  icons: {
    icon: '/icon.svg',
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  colorScheme: 'light dark',
  themeColor: '#F7F8FC',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning className="bg-background">
      <head><script dangerouslySetInnerHTML={{__html:appearanceBoot}}/></head>
      <body className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased`}>
        <AppearanceSync/>
        {children}
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
