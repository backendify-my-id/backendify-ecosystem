import './global.css'
import type { Metadata } from 'next'
import { ThemeProvider, ToastProvider } from '@monorepo/ui'

export const metadata: Metadata = {
  title: 'Backendify Admin Dashboard',
  description: 'Internal governance and service monitoring system for Backendify Ecosystem.',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          suppressHydrationWarning
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var s=localStorage.getItem('theme')||'dark';document.documentElement.classList.remove('light','dark');if(s==='system'){document.documentElement.classList.add(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');}else{document.documentElement.classList.add(s);}}catch(e){}})();`,
          }}
        />
      </head>
      <body>
        <ThemeProvider defaultTheme="dark">
          <ToastProvider>
            {children}
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
