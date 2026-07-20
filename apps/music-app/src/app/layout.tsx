import './global.css';
import type { Metadata } from 'next';
import { ThemeProvider, ToastProvider } from '@monorepo/ui';
import { PlaybackProvider } from '@/contexts/PlaybackContext';

export const metadata: Metadata = {
  title: 'Backendify Music App (PWA)',
  description: 'Adaptive HLS music streaming web application with offline mode support.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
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
      <body className="antialiased min-h-screen bg-background text-foreground">
        <ThemeProvider defaultTheme="dark">
          <ToastProvider>
            <PlaybackProvider>
              {children}
            </PlaybackProvider>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
