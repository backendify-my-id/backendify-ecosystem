import './global.css';
import type { Metadata } from 'next';
import { ThemeProvider, ToastProvider } from '@monorepo/ui';
import { DashboardLayout } from '@/components/DashboardLayout';

export const metadata: Metadata = {
  title: 'WhatsApp Contact & Message Manager',
  description: 'Manage WhatsApp devices, contacts, templates, and bulk safe broadcasts.',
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
      <body>
        <ThemeProvider defaultTheme="dark">
          <ToastProvider>
            <DashboardLayout>
              {children}
            </DashboardLayout>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
