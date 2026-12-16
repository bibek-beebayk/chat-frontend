import type { Metadata, Viewport } from 'next';
import { Suspense } from 'react';
import { Inter, Space_Grotesk } from 'next/font/google';
import { AuthProvider } from '@/contexts/AuthContext';
import '@/styles/globals.css';
import { FloatingChat } from '@/components/chat/FloatingChat';
import { Footer } from '@/components/layout/Footer';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { RouteLoadingBar } from '@/components/layout/RouteLoadingBar';
import { PWAManager } from '@/components/PWAManager';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { OnboardingGuard } from '@/components/auth/OnboardingGuard';
import { AnalyticsTracker } from '@/components/analytics/AnalyticsTracker';
import { CelebrationManager } from '@/components/celebrations/CelebrationManager';

const inter = Inter({ subsets: ['latin'] });
const spaceGrotesk = Space_Grotesk({
    subsets: ['latin'],
    weight: ['600', '700'],
    variable: '--font-display',
});

export const metadata: Metadata = {
    title: 'Rollin Community',
    description: 'Rollin Community Chat Application',
    manifest: "/manifest.json",
    icons: {
        // Multiple explicit sizes rather than just favicon.ico - modern
        // Chrome/Firefox/Edge prefer a sized PNG <link> over the .ico when
        // both are declared, and .ico alone doesn't cover iOS home-screen
        // icons at all (that's the separate `apple` entry below).
        icon: [
            { url: "/favicon.ico", sizes: "any" },
            { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
            { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
            { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
            { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
        ],
        shortcut: "/favicon.ico",
        apple: "/apple-touch-icon.png",
    },
    appleWebApp: {
        capable: true,
        statusBarStyle: "black-translucent",
        title: "Rollin",
        startupImage: [
            "/icon-512.png",
        ],
    },
    openGraph: {
        title: 'Rollin Community',
        description: 'Rollin Community Chat Application',
        images: ['/icon-512.png'],
        type: 'website',
        siteName: 'Rollin Community',
    },
    twitter: {
        card: 'summary_large_image',
        title: 'Rollin Community',
        description: 'Rollin Community Chat Application',
        images: ['/icon-512.png'],
    },
};


export const viewport: Viewport = {
    width: 'device-width',
    initialScale: 1,
    maximumScale: 1,
    userScalable: false,
    themeColor: "#0B0814",
};

const THEME_INIT_SCRIPT = `(function(){try{
var ACCENTS=['#8b5cf6','#10b981','#0ea5e9','#f59e0b','#f43f5e','#6366f1'];
var mode=localStorage.getItem('rollin_theme_mode');
if(mode!=='dark'&&mode!=='light'&&mode!=='system')mode='dark';
var resolved=mode==='system'?(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):mode;
var visual=localStorage.getItem('rollin_visual_style');
if(visual!=='card'&&visual!=='flat')visual='card';
var rawAccent=(localStorage.getItem('rollin_accent_color')||'').trim().toLowerCase();
if(rawAccent==='var(--color-primary)')rawAccent='#8b5cf6';
var accent=ACCENTS.indexOf(rawAccent)!==-1?rawAccent:'#8b5cf6';
var hex=accent.replace('#','');
if(hex.length===3)hex=hex[0]+hex[0]+hex[1]+hex[1]+hex[2]+hex[2];
var n=parseInt(hex,16),r=(n>>16)&255,g=(n>>8)&255,b=n&255;
var rn=r/255,gn=g/255,bn=b/255,mx=Math.max(rn,gn,bn),mn=Math.min(rn,gn,bn),d=mx-mn;
var h=0,l=(mx+mn)/2,s=d===0?0:d/(1-Math.abs(2*l-1));
if(d!==0){if(mx===rn)h=((gn-bn)/d)%6;else if(mx===gn)h=(bn-rn)/d+2;else h=(rn-gn)/d+4;}
h=Math.round((h*60+360)%360);s=Math.round(s*100);l=Math.round(l*100);
var cl=function(v,lo,hi){return Math.max(lo,Math.min(hi,v));};
var hsl=function(hh,ss,ll){return 'hsl('+cl(Math.round(hh),0,360)+', '+cl(Math.round(ss),0,100)+'%, '+cl(Math.round(ll),0,100)+'%)';};
var primary,primaryDark,primaryLight,primaryText,secondary;
if(resolved==='light'){
  var sat=cl(s,50,80),ll=cl(l,36,52);
  primary=hsl(h,sat,ll);primaryDark=hsl(h,sat,ll-8);primaryLight=hsl(h,sat,Math.min(60,ll+8));
  primaryText=hsl(h,cl(sat,55,85),(h>=35&&h<=195)?32:38);
  secondary=hsl((h+34)%360,cl(sat-4,50,80),cl(ll,36,52));
}else{
  var satD=cl(s,45,80);
  primary=hsl(h,satD,l);primaryDark=hsl(h,satD,Math.max(25,l-10));primaryLight=hsl(h,satD,Math.min(72,l+10));
  primaryText=primaryLight;secondary=hsl((h+34)%360,Math.max(45,satD-6),Math.min(70,l+4));
}
var root=document.documentElement;
root.setAttribute('data-theme',resolved);
root.setAttribute('data-visual-style',visual);
root.style.setProperty('--color-accent',accent);
root.style.setProperty('--color-accent-rgb',r+' '+g+' '+b);
root.style.setProperty('--color-primary',primary);
root.style.setProperty('--color-primary-dark',primaryDark);
root.style.setProperty('--color-primary-light',primaryLight);
root.style.setProperty('--color-primary-text',primaryText);
root.style.setProperty('--color-secondary',secondary);
root.style.setProperty('--color-primary-rgb',r+' '+g+' '+b);
var tc=resolved==='light'?'#f7f7f8':'#0B0814';
var m=document.querySelector('meta[name="theme-color"]');
if(!m){m=document.createElement('meta');m.name='theme-color';document.head.appendChild(m);}
m.content=tc;
}catch(e){}})();`;

import { NotificationProvider } from '@/contexts/NotificationContext';
import { NotificationPromptProvider } from '@/components/notifications/NotificationPrompt';

export default function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <html lang="en" className={spaceGrotesk.variable} suppressHydrationWarning>
            <head>
                <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
            </head>
            <body className={inter.className} style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
                <ErrorBoundary>
                    <PWAManager />
                    <ThemeProvider>
                        <AuthProvider>
                            <NotificationProvider>
                              <NotificationPromptProvider>
                                <OnboardingGuard>
                                    <Suspense fallback={null}>
                                        <RouteLoadingBar />
                                        <AnalyticsTracker />
                                    </Suspense>
                                    {children}
                                    <MobileBottomNav />
                                    <Footer />
                                    <FloatingChat />
                                    <CelebrationManager />
                                </OnboardingGuard>
                              </NotificationPromptProvider>
                            </NotificationProvider>
                        </AuthProvider>
                    </ThemeProvider>
                </ErrorBoundary>
            </body>
        </html>
    );
}
