'use client';

import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';

export type ThemeMode = 'dark' | 'light' | 'system';
export type VisualStyle = 'card' | 'flat';
export type ResolvedTheme = 'dark' | 'light';

type AccentOption = {
    id: string;
    label: string;
    value: string;
};

type ThemeContextValue = {
    themeMode: ThemeMode;
    resolvedTheme: ResolvedTheme;
    accentColor: string;
    visualStyle: VisualStyle;
    accentOptions: AccentOption[];
    setThemeMode: (mode: ThemeMode) => void;
    setAccentColor: (color: string) => void;
    setVisualStyle: (style: VisualStyle) => void;
};

const STORAGE_KEYS = {
    themeMode: 'rollin_theme_mode',
    accentColor: 'rollin_accent_color',
    visualStyle: 'rollin_visual_style',
};

const THEME_COLORS: Record<ResolvedTheme, string> = {
    dark: '#0B0814',
    light: '#f7f7f8',
};

const ACCENT_OPTIONS: AccentOption[] = [
    { id: 'violet', label: 'Violet', value: '#8b5cf6' },
    { id: 'emerald', label: 'Emerald', value: '#10b981' },
    { id: 'sky', label: 'Sky', value: '#0ea5e9' },
    { id: 'amber', label: 'Amber', value: '#f59e0b' },
    { id: 'rose', label: 'Rose', value: '#f43f5e' },
    { id: 'indigo', label: 'Indigo', value: '#6366f1' },
];

const DEFAULT_THEME_MODE: ThemeMode = 'dark';
const DEFAULT_ACCENT = ACCENT_OPTIONS[0].value;
const DEFAULT_VISUAL_STYLE: VisualStyle = 'card';

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
    const normalized = hex.replace('#', '').trim();
    const full = normalized.length === 3
        ? normalized.split('').map((c) => c + c).join('')
        : normalized;
    const int = Number.parseInt(full, 16);
    return {
        r: (int >> 16) & 255,
        g: (int >> 8) & 255,
        b: int & 255,
    };
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const delta = max - min;
    let h = 0;
    const l = (max + min) / 2;
    const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));

    if (delta !== 0) {
        if (max === rn) h = ((gn - bn) / delta) % 6;
        else if (max === gn) h = (bn - rn) / delta + 2;
        else h = (rn - gn) / delta + 4;
    }

    h = Math.round((h * 60 + 360) % 360);
    return { h, s: Math.round(s * 100), l: Math.round(l * 100) };
}

function hslString(h: number, s: number, l: number): string {
    const hh = Math.max(0, Math.min(360, Math.round(h)));
    const ss = Math.max(0, Math.min(100, Math.round(s)));
    const ll = Math.max(0, Math.min(100, Math.round(l)));
    return `hsl(${hh}, ${ss}%, ${ll}%)`;
}

function buildPaletteFromAccent(hex: string, resolvedTheme: ResolvedTheme): {
    primary: string;
    primaryDark: string;
    primaryLight: string;
    primaryText: string;
    secondary: string;
    rgb: string;
} {
    const { r, g, b } = hexToRgb(hex);
    const { h, s, l } = rgbToHsl(r, g, b);

    if (resolvedTheme === 'light') {
        const sat = clamp(s, 50, 80);
        const lightL = clamp(l, 36, 52);
        const primary = hslString(h, sat, lightL);
        const primaryDark = hslString(h, sat, lightL - 8);
        const primaryLight = hslString(h, sat, Math.min(60, lightL + 8));
        // Yellow/green/cyan hues have higher perceptual luminance, so drop
        // lightness slightly lower to guarantee >= 4.5:1 contrast on white.
        const textL = h >= 35 && h <= 195 ? 32 : 38;
        const primaryText = hslString(h, clamp(sat, 55, 85), textL);
        const secondary = hslString((h + 34) % 360, clamp(sat - 4, 50, 80), clamp(lightL, 36, 52));
        return {
            primary,
            primaryDark,
            primaryLight,
            primaryText,
            secondary,
            rgb: `${r} ${g} ${b}`,
        };
    }

    // Dark mode: preserve existing palette values identically.
    const sat = clamp(s, 45, 80);
    const primary = hslString(h, sat, l);
    const primaryDark = hslString(h, sat, Math.max(25, l - 10));
    const primaryLight = hslString(h, sat, Math.min(72, l + 10));
    const secondary = hslString((h + 34) % 360, Math.max(45, sat - 6), Math.min(70, l + 4));
    return {
        primary,
        primaryDark,
        primaryLight,
        primaryText: primaryLight,
        secondary,
        rgb: `${r} ${g} ${b}`,
    };
}

function syncThemeColorMeta(resolved: ResolvedTheme) {
    if (typeof document === 'undefined') return;
    const color = THEME_COLORS[resolved];
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'theme-color';
        document.head.appendChild(meta);
    }
    meta.content = color;
}

function applyThemeToDom(resolved: ResolvedTheme, accentColor: string, visualStyle: VisualStyle) {
    if (typeof document === 'undefined') return;
    const palette = buildPaletteFromAccent(accentColor, resolved);
    const root = document.documentElement;
    root.setAttribute('data-theme', resolved);
    root.setAttribute('data-visual-style', visualStyle);
    root.style.setProperty('--color-accent', accentColor);
    root.style.setProperty('--color-accent-rgb', palette.rgb);
    root.style.setProperty('--color-primary', palette.primary);
    root.style.setProperty('--color-primary-dark', palette.primaryDark);
    root.style.setProperty('--color-primary-light', palette.primaryLight);
    root.style.setProperty('--color-primary-text', palette.primaryText);
    root.style.setProperty('--color-secondary', palette.secondary);
    root.style.setProperty('--color-primary-rgb', palette.rgb);
    syncThemeColorMeta(resolved);
}

function getStoredThemeMode(): ThemeMode {
    if (typeof window === 'undefined') return DEFAULT_THEME_MODE;
    try {
        const raw = localStorage.getItem(STORAGE_KEYS.themeMode);
        if (raw === 'dark' || raw === 'light' || raw === 'system') return raw;
    } catch {
        // ignore storage errors
    }
    return DEFAULT_THEME_MODE;
}

function getStoredVisualStyle(): VisualStyle {
    if (typeof window === 'undefined') return DEFAULT_VISUAL_STYLE;
    try {
        const raw = localStorage.getItem(STORAGE_KEYS.visualStyle);
        if (raw === 'card' || raw === 'flat') return raw;
    } catch {
        // ignore storage errors
    }
    return DEFAULT_VISUAL_STYLE;
}

function getStoredAccent(): string {
    if (typeof window === 'undefined') return DEFAULT_ACCENT;
    try {
        const raw = localStorage.getItem(STORAGE_KEYS.accentColor);
        const normalized = raw?.trim().toLowerCase();
        if (!normalized) return DEFAULT_ACCENT;
        // Backward compatibility for previously stored invalid violet token.
        if (normalized === 'var(--color-primary)') return '#8b5cf6';
        const exists = ACCENT_OPTIONS.some((option) => option.value.toLowerCase() === normalized);
        return exists ? normalized : DEFAULT_ACCENT;
    } catch {
        return DEFAULT_ACCENT;
    }
}

function resolveTheme(mode: ThemeMode): ResolvedTheme {
    if (mode === 'dark' || mode === 'light') return mode;
    if (typeof window === 'undefined') return 'dark';
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getInitialResolvedTheme(): ResolvedTheme {
    if (typeof document !== 'undefined') {
        const attr = document.documentElement.getAttribute('data-theme');
        if (attr === 'light' || attr === 'dark') return attr;
    }
    return 'dark';
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [themeMode, setThemeModeState] = useState<ThemeMode>(DEFAULT_THEME_MODE);
    const [accentColor, setAccentColorState] = useState<string>(DEFAULT_ACCENT);
    const [visualStyle, setVisualStyleState] = useState<VisualStyle>(DEFAULT_VISUAL_STYLE);
    const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(getInitialResolvedTheme);
    const hydratedRef = useRef(false);

    useEffect(() => {
        const storedMode = getStoredThemeMode();
        const storedAccent = getStoredAccent();
        const storedVisual = getStoredVisualStyle();
        const nextResolved = resolveTheme(storedMode);
        hydratedRef.current = true;
        setThemeModeState(storedMode);
        setAccentColorState(storedAccent);
        setVisualStyleState(storedVisual);
        setResolvedTheme(nextResolved);
        applyThemeToDom(nextResolved, storedAccent, storedVisual);
    }, []);

    useEffect(() => {
        if (!hydratedRef.current) return;
        const next = resolveTheme(themeMode);
        setResolvedTheme(next);
        applyThemeToDom(next, accentColor, visualStyle);

        if (typeof window !== 'undefined') {
            try {
                localStorage.setItem(STORAGE_KEYS.themeMode, themeMode);
            } catch {
                // ignore storage errors
            }
        }
    }, [themeMode, accentColor, visualStyle]);

    useEffect(() => {
        if (themeMode !== 'system' || typeof window === 'undefined') return;
        const media = window.matchMedia('(prefers-color-scheme: dark)');
        const handleChange = () => {
            const next: ResolvedTheme = media.matches ? 'dark' : 'light';
            setResolvedTheme(next);
            applyThemeToDom(next, accentColor, visualStyle);
        };
        media.addEventListener('change', handleChange);
        return () => media.removeEventListener('change', handleChange);
    }, [themeMode, accentColor, visualStyle]);

    const setThemeMode = (mode: ThemeMode) => {
        setThemeModeState(mode);
    };

    const setAccentColor = (color: string) => {
        setAccentColorState(color);
        if (typeof window !== 'undefined') {
            try {
                localStorage.setItem(STORAGE_KEYS.accentColor, color);
            } catch {
                // ignore storage errors
            }
        }
    };

    const setVisualStyle = (style: VisualStyle) => {
        setVisualStyleState(style);
        if (typeof window !== 'undefined') {
            try {
                localStorage.setItem(STORAGE_KEYS.visualStyle, style);
            } catch {
                // ignore storage errors
            }
        }
    };

    const value = useMemo<ThemeContextValue>(
        () => ({
            themeMode,
            resolvedTheme,
            accentColor,
            visualStyle,
            accentOptions: ACCENT_OPTIONS,
            setThemeMode,
            setAccentColor,
            setVisualStyle,
        }),
        [themeMode, resolvedTheme, accentColor, visualStyle]
    );

    return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
    const context = useContext(ThemeContext);
    if (!context) {
        throw new Error('useTheme must be used inside ThemeProvider');
    }
    return context;
}
