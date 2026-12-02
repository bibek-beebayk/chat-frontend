'use client';

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ConfirmDialog } from '@/components/staff/ConfirmDialog';
import { ApiError } from '@/lib/api';
import { AnnouncementInput, computeAnnouncementStatus } from '@/lib/announcements';
import { Announcement } from '@/types';
import { AnnouncementPreview } from './AnnouncementPreview';
import {
    ANNOUNCEMENT_TEMPLATES,
    AUDIENCE_OPTIONS,
    AnnouncementTemplate,
    CATEGORY_OPTIONS,
    PRIORITY_OPTIONS,
    getAudienceLabel,
    localDateTimeToIso,
    stripHtml,
    toLocalDateTimeInputValue,
} from './templates';
import styles from './AnnouncementComposer.module.css';

const DRAFT_STORAGE_KEY = 'rollin:announcement-draft:new';
const FOCUSABLE_SELECTOR =
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

type PublishMode = 'now' | 'schedule' | 'draft';

export interface AnnouncementComposerProps {
    open: boolean;
    editing: Announcement | null;
    pinnedCount: number;
    audienceCounts: Partial<Record<string, number>>;
    authorName?: string;
    onClose: () => void;
    onSave: (input: AnnouncementInput, editingId: number | null) => Promise<void>;
}

interface DraftSnapshot {
    title: string;
    summary: string;
    content: string;
    category: string;
    audience: string;
    priority: string;
    publishMode: PublishMode;
    scheduledAt: string;
    isPinned: boolean;
    notifyOnPublish: boolean;
    autoExpire: boolean;
    expiresAt: string;
}

function defaultSnapshot(): DraftSnapshot {
    return {
        title: '',
        summary: '',
        content: '',
        category: 'general',
        audience: 'all',
        priority: 'normal',
        publishMode: 'now',
        scheduledAt: '',
        isPinned: false,
        notifyOnPublish: false,
        autoExpire: false,
        expiresAt: '',
    };
}

function snapshotFromAnnouncement(item: Announcement): DraftSnapshot {
    const st = computeAnnouncementStatus(item);
    let publishMode: PublishMode = 'now';
    if (!item.is_published) publishMode = 'draft';
    else if (st === 'scheduled') publishMode = 'schedule';
    return {
        title: item.title || '',
        summary: item.summary || '',
        content: item.content || '',
        category: item.category || 'general',
        audience: item.audience || 'all',
        priority: item.priority || 'normal',
        publishMode,
        scheduledAt: item.published_at ? toLocalDateTimeInputValue(item.published_at) : '',
        isPinned: Boolean(item.is_pinned),
        notifyOnPublish: Boolean(item.notify_on_publish),
        autoExpire: Boolean(item.expires_at),
        expiresAt: item.expires_at ? toLocalDateTimeInputValue(item.expires_at) : '',
    };
}

function extractErrorMessage(err: unknown): string {
    if (err instanceof ApiError) {
        if (err.errors && typeof err.errors === 'object') {
            const entries = Object.values(err.errors).flat();
            const first = entries.find((v) => typeof v === 'string' && v.trim());
            if (typeof first === 'string') return first;
        }
        return err.message || 'Unable to save announcement.';
    }
    if (err instanceof Error) return err.message;
    return 'Unable to save announcement.';
}

export function AnnouncementComposer({
    open,
    editing,
    pinnedCount,
    audienceCounts,
    authorName,
    onClose,
    onSave,
}: AnnouncementComposerProps) {
    const titleId = useId();
    const drawerRef = useRef<HTMLDivElement | null>(null);
    const editorRef = useRef<HTMLDivElement | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const previousFocusRef = useRef<HTMLElement | null>(null);

    const [mounted, setMounted] = useState(false);
    const [form, setForm] = useState<DraftSnapshot>(defaultSnapshot);
    const [initialJson, setInitialJson] = useState('');
    const [draftRestored, setDraftRestored] = useState(false);

    const [coverFile, setCoverFile] = useState<File | null>(null);
    const [coverObjectUrl, setCoverObjectUrl] = useState<string | null>(null);
    const [dragOver, setDragOver] = useState(false);

    const [linkPromptOpen, setLinkPromptOpen] = useState(false);
    const [linkUrl, setLinkUrl] = useState('');
    const savedSelectionRef = useRef<Range | null>(null);

    const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [pendingTemplate, setPendingTemplate] = useState<AnnouncementTemplate | null>(null);
    const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
    const [confirmNotifyOpen, setConfirmNotifyOpen] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    // Manage object URL for newly picked cover file
    useEffect(() => {
        if (!coverFile) {
            setCoverObjectUrl(null);
            return;
        }
        const url = URL.createObjectURL(coverFile);
        setCoverObjectUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [coverFile]);

    // Initialize form state whenever composer opens or editing target changes
    useEffect(() => {
        if (!open) return;
        setError(null);
        setCoverFile(null);
        setMobilePreviewOpen(false);
        setLinkPromptOpen(false);
        setLinkUrl('');

        let next: DraftSnapshot;
        let restored = false;

        if (editing) {
            next = snapshotFromAnnouncement(editing);
        } else {
            next = defaultSnapshot();
            try {
                const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
                if (raw) {
                    const parsed = JSON.parse(raw) as Partial<DraftSnapshot>;
                    if (parsed && (parsed.title || parsed.summary || stripHtml(parsed.content))) {
                        next = { ...next, ...parsed };
                        restored = true;
                    }
                }
            } catch {
                // ignore storage errors
            }
        }

        setForm(next);
        setDraftRestored(restored);
        setInitialJson(JSON.stringify(editing ? next : defaultSnapshot()));

        // Sync contentEditable DOM on next tick
        window.setTimeout(() => {
            if (editorRef.current) {
                editorRef.current.innerHTML = next.content || '';
            }
        }, 0);
    }, [open, editing]);

    const isDirty = useMemo(() => {
        if (coverFile) return true;
        return JSON.stringify(form) !== initialJson;
    }, [coverFile, form, initialJson]);

    // Autosave new announcement drafts
    useEffect(() => {
        if (!open || editing) return;
        const hasContent = Boolean(form.title.trim() || form.summary.trim() || stripHtml(form.content));
        try {
            if (hasContent) {
                window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(form));
            } else {
                window.localStorage.removeItem(DRAFT_STORAGE_KEY);
            }
        } catch {
            // ignore storage errors
        }
    }, [open, editing, form]);

    const requestClose = useCallback(() => {
        if (saving) return;
        if (isDirty) {
            setConfirmDiscardOpen(true);
            return;
        }
        onClose();
    }, [isDirty, onClose, saving]);

    // Focus trap, Escape handler, body scroll lock
    useEffect(() => {
        if (!open) return;
        previousFocusRef.current = document.activeElement as HTMLElement | null;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        const timer = window.setTimeout(() => {
            const firstInput = drawerRef.current?.querySelector<HTMLElement>('input[type="text"]');
            firstInput?.focus();
        }, 10);

        const handleKeyDown = (event: KeyboardEvent) => {
            if (confirmDiscardOpen || confirmNotifyOpen || pendingTemplate) return;
            if (event.key === 'Escape') {
                event.preventDefault();
                requestClose();
                return;
            }
            if (event.key === 'Tab' && drawerRef.current) {
                const focusables = Array.from(
                    drawerRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
                );
                if (focusables.length === 0) return;
                const first = focusables[0];
                const last = focusables[focusables.length - 1];
                if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault();
                    last.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first.focus();
                }
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => {
            window.clearTimeout(timer);
            document.removeEventListener('keydown', handleKeyDown);
            document.body.style.overflow = prevOverflow;
            previousFocusRef.current?.focus();
        };
    }, [open, confirmDiscardOpen, confirmNotifyOpen, pendingTemplate, requestClose]);

    const updateField = <K extends keyof DraftSnapshot>(key: K, value: DraftSnapshot[K]) => {
        setForm((prev) => ({ ...prev, [key]: value }));
    };

    const applyTemplate = (tpl: AnnouncementTemplate) => {
        setForm((prev) => ({
            ...prev,
            title: tpl.title,
            summary: tpl.summary,
            content: tpl.content,
            category: tpl.category,
            audience: tpl.audience,
            priority: tpl.priority,
        }));
        if (editorRef.current) {
            editorRef.current.innerHTML = tpl.content;
        }
        setPendingTemplate(null);
    };

    const handleTemplateClick = (tpl: AnnouncementTemplate) => {
        const hasText = Boolean(form.title.trim() || form.summary.trim() || stripHtml(form.content));
        if (hasText) {
            setPendingTemplate(tpl);
        } else {
            applyTemplate(tpl);
        }
    };

    const discardSavedDraft = () => {
        try {
            window.localStorage.removeItem(DRAFT_STORAGE_KEY);
        } catch {
            // ignore
        }
        const fresh = defaultSnapshot();
        setForm(fresh);
        setDraftRestored(false);
        setInitialJson(JSON.stringify(fresh));
        if (editorRef.current) editorRef.current.innerHTML = '';
    };

    const execRichCommand = (command: string, value?: string) => {
        editorRef.current?.focus();
        document.execCommand(command, false, value);
        if (editorRef.current) {
            updateField('content', editorRef.current.innerHTML);
        }
    };

    const openLinkPrompt = () => {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0) {
            savedSelectionRef.current = sel.getRangeAt(0).cloneRange();
        }
        setLinkUrl('https://');
        setLinkPromptOpen(true);
    };

    const insertLink = () => {
        const trimmed = linkUrl.trim();
        if (!trimmed) {
            setLinkPromptOpen(false);
            return;
        }
        editorRef.current?.focus();
        const sel = window.getSelection();
        if (sel && savedSelectionRef.current) {
            sel.removeAllRanges();
            sel.addRange(savedSelectionRef.current);
        }
        const safeUrl = /^https?:\/\//i.test(trimmed) || trimmed.startsWith('/') ? trimmed : `https://${trimmed}`;
        document.execCommand('createLink', false, safeUrl);
        if (editorRef.current) {
            updateField('content', editorRef.current.innerHTML);
        }
        setLinkPromptOpen(false);
        setLinkUrl('');
    };

    const handlePastePlainText = (event: React.ClipboardEvent<HTMLDivElement>) => {
        event.preventDefault();
        const plain = event.clipboardData.getData('text/plain');
        document.execCommand('insertText', false, plain);
        if (editorRef.current) {
            updateField('content', editorRef.current.innerHTML);
        }
    };

    const handleFilePicked = (file: File | null) => {
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            setError('Please choose an image file for the cover.');
            return;
        }
        setError(null);
        setCoverFile(file);
    };

    const pinLimitReached = pinnedCount >= 3 && !(editing && editing.is_pinned);
    const alreadyNotified = Boolean(editing?.notified_at);

    const buildValidatedInput = (): AnnouncementInput | null => {
        setError(null);
        const trimmedTitle = form.title.trim();
        if (!trimmedTitle) {
            setError('Title is required.');
            return null;
        }
        if (trimmedTitle.length > 220) {
            setError('Title must be 220 characters or fewer.');
            return null;
        }
        if (form.summary.length > 360) {
            setError('Summary must be 360 characters or fewer.');
            return null;
        }
        if (form.isPinned && pinLimitReached) {
            setError('Only 3 announcements can be pinned. Unpin one first.');
            return null;
        }

        let isPublished = true;
        let publishedAtIso: string | null = null;

        if (form.publishMode === 'draft') {
            isPublished = false;
            publishedAtIso = null;
        } else if (form.publishMode === 'schedule') {
            isPublished = true;
            publishedAtIso = localDateTimeToIso(form.scheduledAt);
            if (!publishedAtIso) {
                setError('Choose a scheduled publish date and time.');
                return null;
            }
            if (Date.parse(publishedAtIso) <= Date.now()) {
                setError('Scheduled publish time must be in the future.');
                return null;
            }
        } else {
            isPublished = true;
            // If editing an already-live announcement, keep its existing published_at; otherwise publish now
            if (editing && editing.is_published && editing.published_at && Date.parse(editing.published_at) <= Date.now()) {
                publishedAtIso = editing.published_at;
            } else {
                publishedAtIso = new Date().toISOString();
            }
        }

        let expiresAtIso: string | null = null;
        if (form.autoExpire) {
            expiresAtIso = localDateTimeToIso(form.expiresAt);
            if (!expiresAtIso) {
                setError('Choose an expiry date and time or turn off auto-expire.');
                return null;
            }
            const refMs = publishedAtIso ? Date.parse(publishedAtIso) : Date.now();
            if (Date.parse(expiresAtIso) <= refMs) {
                setError('Expiry time must be after the publish time.');
                return null;
            }
        }

        return {
            title: trimmedTitle,
            summary: form.summary.trim(),
            content: form.content,
            category: form.category,
            audience: form.audience,
            priority: form.priority,
            is_pinned: form.isPinned,
            is_published: isPublished,
            published_at: publishedAtIso,
            expires_at: expiresAtIso,
            notify_on_publish: form.notifyOnPublish,
            cover_image: coverFile,
        };
    };

    const executeSave = async (input: AnnouncementInput) => {
        setSaving(true);
        setError(null);
        try {
            await onSave(input, editing ? editing.id : null);
            if (!editing) {
                try {
                    window.localStorage.removeItem(DRAFT_STORAGE_KEY);
                } catch {
                    // ignore
                }
            }
            setConfirmNotifyOpen(false);
            onClose();
        } catch (err) {
            setConfirmNotifyOpen(false);
            setError(extractErrorMessage(err));
        } finally {
            setSaving(false);
        }
    };

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        const input = buildValidatedInput();
        if (!input) return;

        // Confirm before publishing now + notifying members if not already notified
        if (form.publishMode === 'now' && form.notifyOnPublish && !alreadyNotified) {
            setConfirmNotifyOpen(true);
            return;
        }
        await executeSave(input);
    };

    const activeAudienceCount = audienceCounts[form.audience];
    const audienceCountText =
        typeof activeAudienceCount === 'number'
            ? `${activeAudienceCount} active ${getAudienceLabel(form.audience).toLowerCase()}`
            : getAudienceLabel(form.audience);

    const coverPreviewUrl = coverObjectUrl || editing?.cover_image || null;

    const primaryCtaLabel =
        form.publishMode === 'draft'
            ? 'Save draft'
            : form.publishMode === 'schedule'
              ? 'Schedule announcement'
              : editing
                ? 'Save changes'
                : form.notifyOnPublish
                  ? 'Publish & notify'
                  : 'Publish now';

    if (!open || !mounted) return null;

    return createPortal(
        <div
            className={styles.backdrop}
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) {
                    requestClose();
                }
            }}
        >
            <div
                ref={drawerRef}
                className={`${styles.drawer} ${mobilePreviewOpen ? styles.mobileShowingPreview : ''}`}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
            >
                <header className={styles.drawerHeader}>
                    <div className={styles.headerTitleWrap}>
                        <span className={styles.headerEyebrow}>
                            {editing ? 'EDIT ANNOUNCEMENT' : 'NEW ANNOUNCEMENT'}
                        </span>
                        <h2 id={titleId}>{editing ? editing.title || 'Edit announcement' : 'Compose announcement'}</h2>
                    </div>
                    <div className={styles.headerActions}>
                        <button
                            type="button"
                            className={styles.mobilePreviewBtn}
                            onClick={() => setMobilePreviewOpen((prev) => !prev)}
                        >
                            {mobilePreviewOpen ? 'Back to editor' : 'Preview'}
                        </button>
                        <button
                            type="button"
                            className={styles.closeBtn}
                            onClick={requestClose}
                            disabled={saving}
                            aria-label="Close composer"
                        >
                            ×
                        </button>
                    </div>
                </header>

                <div className={styles.drawerBody}>
                    <form id="announcement-composer-form" className={styles.formCol} onSubmit={handleSubmit}>
                        {draftRestored && !editing && (
                            <div className={styles.draftNotice} role="status">
                                <span>Restored your unsaved draft.</span>
                                <button type="button" className={styles.draftDiscardBtn} onClick={discardSavedDraft}>
                                    Discard draft
                                </button>
                            </div>
                        )}

                        {error && (
                            <div className={styles.errorBanner} role="alert">
                                {error}
                            </div>
                        )}

                        {!editing && (
                            <div className={styles.field}>
                                <span className={styles.sectionLabel}>Quick templates</span>
                                <div className={styles.templateRow}>
                                    {ANNOUNCEMENT_TEMPLATES.map((tpl) => (
                                        <button
                                            key={tpl.id}
                                            type="button"
                                            className={styles.templateBtn}
                                            onClick={() => handleTemplateClick(tpl)}
                                        >
                                            {tpl.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className={styles.field}>
                            <label className={styles.sectionLabel} htmlFor="ann-title-input">
                                <span>Title</span>
                                <span className={`${styles.counter} ${form.title.length > 200 ? styles.counterWarn : ''}`}>
                                    {form.title.length} / 220
                                </span>
                            </label>
                            <input
                                id="ann-title-input"
                                type="text"
                                maxLength={220}
                                className={styles.textInput}
                                value={form.title}
                                onChange={(e) => updateField('title', e.target.value)}
                                placeholder="Clear, scannable headline"
                                disabled={saving}
                            />
                        </div>

                        <div className={styles.field}>
                            <label className={styles.sectionLabel} htmlFor="ann-summary-input">
                                <span>Summary</span>
                                <span className={`${styles.counter} ${form.summary.length > 320 ? styles.counterWarn : ''}`}>
                                    {form.summary.length} / 360
                                </span>
                            </label>
                            <input
                                id="ann-summary-input"
                                type="text"
                                maxLength={360}
                                className={styles.textInput}
                                value={form.summary}
                                onChange={(e) => updateField('summary', e.target.value)}
                                placeholder="Short preview shown in the list and notifications"
                                disabled={saving}
                            />
                        </div>

                        <div className={styles.field}>
                            <span className={styles.sectionLabel}>Category</span>
                            <div className={styles.chipGroup} role="group" aria-label="Category">
                                {CATEGORY_OPTIONS.map((opt) => (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        aria-pressed={form.category === opt.value}
                                        className={`${styles.chipBtn} ${form.category === opt.value ? styles.chipBtnActive : ''}`}
                                        onClick={() => updateField('category', opt.value)}
                                        disabled={saving}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className={styles.field}>
                            <span className={styles.sectionLabel}>Audience</span>
                            <div className={styles.chipGroup} role="group" aria-label="Audience">
                                {AUDIENCE_OPTIONS.map((opt) => (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        aria-pressed={form.audience === opt.value}
                                        className={`${styles.chipBtn} ${form.audience === opt.value ? styles.chipBtnActive : ''}`}
                                        onClick={() => updateField('audience', opt.value)}
                                        disabled={saving}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className={styles.field}>
                            <span className={styles.sectionLabel}>Priority</span>
                            <div className={styles.chipGroup} role="group" aria-label="Priority">
                                {PRIORITY_OPTIONS.map((opt) => {
                                    const active = form.priority === opt.value;
                                    const toneClass = active
                                        ? opt.value === 'urgent'
                                            ? styles.chipBtnUrgent
                                            : opt.value === 'important'
                                              ? styles.chipBtnImportant
                                              : styles.chipBtnActive
                                        : '';
                                    return (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            aria-pressed={active}
                                            className={`${styles.chipBtn} ${toneClass}`}
                                            onClick={() => updateField('priority', opt.value)}
                                            disabled={saving}
                                        >
                                            {opt.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className={styles.field}>
                            <span className={styles.sectionLabel}>Content</span>
                            <div className={styles.editorBox}>
                                <div className={styles.toolbar} role="toolbar" aria-label="Formatting toolbar">
                                    <button type="button" className={styles.toolBtn} onClick={() => execRichCommand('bold')} aria-label="Bold" title="Bold">
                                        <strong>B</strong>
                                    </button>
                                    <button type="button" className={styles.toolBtn} onClick={() => execRichCommand('italic')} aria-label="Italic" title="Italic">
                                        <em>I</em>
                                    </button>
                                    <button type="button" className={styles.toolBtn} onClick={() => execRichCommand('underline')} aria-label="Underline" title="Underline">
                                        <u>U</u>
                                    </button>
                                    <button type="button" className={styles.toolBtn} onClick={() => execRichCommand('formatBlock', '<h3>')} aria-label="Heading" title="Heading">
                                        H3
                                    </button>
                                    <button type="button" className={styles.toolBtn} onClick={() => execRichCommand('insertUnorderedList')} aria-label="Bullet list" title="Bullet list">
                                        • List
                                    </button>
                                    <button type="button" className={styles.toolBtn} onClick={() => execRichCommand('insertOrderedList')} aria-label="Numbered list" title="Numbered list">
                                        1. List
                                    </button>
                                    <button type="button" className={styles.toolBtn} onClick={openLinkPrompt} aria-label="Insert link" title="Insert link">
                                        Link
                                    </button>
                                </div>
                                {linkPromptOpen && (
                                    <div className={styles.linkBar}>
                                        <input
                                            type="url"
                                            value={linkUrl}
                                            onChange={(e) => setLinkUrl(e.target.value)}
                                            placeholder="https://example.com"
                                            aria-label="Link URL"
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    insertLink();
                                                }
                                            }}
                                        />
                                        <button type="button" onClick={insertLink}>Insert</button>
                                        <button type="button" onClick={() => setLinkPromptOpen(false)}>Cancel</button>
                                    </div>
                                )}
                                <div
                                    ref={editorRef}
                                    className={styles.editorArea}
                                    contentEditable={!saving}
                                    role="textbox"
                                    aria-multiline="true"
                                    aria-label="Announcement body"
                                    data-placeholder="Write the full announcement details..."
                                    onInput={(e) => updateField('content', e.currentTarget.innerHTML)}
                                    onPaste={handlePastePlainText}
                                    suppressContentEditableWarning
                                />
                            </div>
                        </div>

                        <div className={styles.field}>
                            <span className={styles.sectionLabel}>Cover image</span>
                            <div
                                className={`${styles.dropZone} ${dragOver ? styles.dropZoneActive : ''}`}
                                onDragOver={(e) => {
                                    e.preventDefault();
                                    setDragOver(true);
                                }}
                                onDragLeave={() => setDragOver(false)}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    setDragOver(false);
                                    handleFilePicked(e.dataTransfer.files?.[0] || null);
                                }}
                            >
                                <div className={styles.dropPrompt}>
                                    <span>Drop an image here or browse from your device.</span>
                                    <button
                                        type="button"
                                        className={styles.browseBtn}
                                        onClick={() => fileInputRef.current?.click()}
                                        disabled={saving}
                                    >
                                        Browse image
                                    </button>
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept="image/*"
                                        style={{ display: 'none' }}
                                        onChange={(e) => handleFilePicked(e.target.files?.[0] || null)}
                                    />
                                </div>
                                {coverPreviewUrl && (
                                    <div className={styles.coverThumbRow}>
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img src={coverPreviewUrl} alt="" className={styles.coverThumb} />
                                        <div className={styles.coverMeta}>
                                            <span>{coverFile ? coverFile.name : 'Current cover image'}</span>
                                        </div>
                                        {coverFile && (
                                            <button
                                                type="button"
                                                className={styles.removeCoverBtn}
                                                onClick={() => setCoverFile(null)}
                                            >
                                                Remove
                                            </button>
                                        )}
                                    </div>
                                )}
                                {editing?.cover_image && !coverFile && (
                                    <p className={styles.helperNote}>Leave empty to keep the current cover image.</p>
                                )}
                            </div>
                        </div>

                        <div className={styles.field}>
                            <span className={styles.sectionLabel}>When</span>
                            <div className={styles.segmented} role="group" aria-label="Publish timing">
                                <button
                                    type="button"
                                    aria-pressed={form.publishMode === 'now'}
                                    className={`${styles.segBtn} ${form.publishMode === 'now' ? styles.segBtnActive : ''}`}
                                    onClick={() => updateField('publishMode', 'now')}
                                    disabled={saving}
                                >
                                    Publish now
                                </button>
                                <button
                                    type="button"
                                    aria-pressed={form.publishMode === 'schedule'}
                                    className={`${styles.segBtn} ${form.publishMode === 'schedule' ? styles.segBtnActive : ''}`}
                                    onClick={() => updateField('publishMode', 'schedule')}
                                    disabled={saving}
                                >
                                    Schedule
                                </button>
                                <button
                                    type="button"
                                    aria-pressed={form.publishMode === 'draft'}
                                    className={`${styles.segBtn} ${form.publishMode === 'draft' ? styles.segBtnActive : ''}`}
                                    onClick={() => updateField('publishMode', 'draft')}
                                    disabled={saving}
                                >
                                    Save draft
                                </button>
                            </div>
                            {form.publishMode === 'schedule' && (
                                <div className={styles.dateInputWrap}>
                                    <label className={styles.helperNote} htmlFor="ann-schedule-input">
                                        Publish date &amp; time (local)
                                    </label>
                                    <input
                                        id="ann-schedule-input"
                                        type="datetime-local"
                                        className={styles.textInput}
                                        value={form.scheduledAt}
                                        onChange={(e) => updateField('scheduledAt', e.target.value)}
                                        disabled={saving}
                                    />
                                </div>
                            )}
                        </div>

                        <div className={styles.toggleList}>
                            <label className={styles.toggleCard}>
                                <div className={styles.toggleText}>
                                    <strong>Pin to top</strong>
                                    <span>
                                        {pinnedCount} of 3 used
                                        {pinLimitReached ? ' — unpin another announcement first' : ''}
                                    </span>
                                </div>
                                <input
                                    type="checkbox"
                                    className={styles.toggleSwitch}
                                    checked={form.isPinned}
                                    onChange={(e) => updateField('isPinned', e.target.checked)}
                                    disabled={saving || (pinLimitReached && !form.isPinned)}
                                    aria-label="Pin to top"
                                />
                            </label>

                            <label className={styles.toggleCard}>
                                <div className={styles.toggleText}>
                                    <strong>Notify members</strong>
                                    <span>
                                        {alreadyNotified
                                            ? 'Notification already sent to members.'
                                            : `Send in-app & push alert to ${audienceCountText}`}
                                    </span>
                                </div>
                                <input
                                    type="checkbox"
                                    className={styles.toggleSwitch}
                                    checked={form.notifyOnPublish}
                                    onChange={(e) => updateField('notifyOnPublish', e.target.checked)}
                                    disabled={saving || alreadyNotified}
                                    aria-label="Notify members"
                                />
                            </label>

                            <div className={styles.toggleCard} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                                <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.85rem', cursor: 'pointer' }}>
                                    <div className={styles.toggleText}>
                                        <strong>Auto-expire</strong>
                                        <span>Hide automatically from members after a set date</span>
                                    </div>
                                    <input
                                        type="checkbox"
                                        className={styles.toggleSwitch}
                                        checked={form.autoExpire}
                                        onChange={(e) => updateField('autoExpire', e.target.checked)}
                                        disabled={saving}
                                        aria-label="Auto-expire"
                                    />
                                </label>
                                {form.autoExpire && (
                                    <input
                                        type="datetime-local"
                                        className={styles.textInput}
                                        value={form.expiresAt}
                                        onChange={(e) => updateField('expiresAt', e.target.value)}
                                        disabled={saving}
                                        aria-label="Expiry date and time"
                                    />
                                )}
                            </div>
                        </div>
                    </form>

                    <aside className={styles.previewCol} aria-label="Member preview">
                        <AnnouncementPreview
                            title={form.title}
                            summary={form.summary}
                            content={form.content}
                            category={form.category}
                            audience={form.audience}
                            priority={form.priority}
                            isPinned={form.isPinned}
                            coverPreviewUrl={coverPreviewUrl}
                            publishedAt={
                                form.publishMode === 'schedule' && form.scheduledAt
                                    ? localDateTimeToIso(form.scheduledAt)
                                    : editing?.published_at || null
                            }
                            authorName={authorName}
                        />
                    </aside>
                </div>

                <footer className={styles.drawerFooter}>
                    <button type="button" className={styles.cancelBtn} onClick={requestClose} disabled={saving}>
                        Cancel
                    </button>
                    <button
                        type="submit"
                        form="announcement-composer-form"
                        className={styles.submitBtn}
                        disabled={saving}
                    >
                        {saving ? 'Saving...' : primaryCtaLabel}
                    </button>
                </footer>
            </div>

            <ConfirmDialog
                open={Boolean(pendingTemplate)}
                title="Replace current draft with template?"
                description="This will overwrite the title, summary, content, and tags you have entered."
                confirmLabel="Use template"
                confirmTone="gold"
                onConfirm={() => {
                    if (pendingTemplate) applyTemplate(pendingTemplate);
                }}
                onCancel={() => setPendingTemplate(null)}
            />

            <ConfirmDialog
                open={confirmDiscardOpen}
                title="Discard unsaved changes?"
                description="You have unsaved edits in this announcement composer."
                confirmLabel="Discard"
                confirmTone="danger"
                onConfirm={() => {
                    setConfirmDiscardOpen(false);
                    onClose();
                }}
                onCancel={() => setConfirmDiscardOpen(false)}
            />

            <ConfirmDialog
                open={confirmNotifyOpen}
                title="Publish and notify members?"
                description={`This will immediately publish "${form.title.trim()}" and send a notification to ${audienceCountText}. Notifications are only sent once and cannot be unsent.`}
                confirmLabel="Publish & notify"
                confirmTone="gold"
                busy={saving}
                onConfirm={() => {
                    const input = buildValidatedInput();
                    if (input) void executeSave(input);
                }}
                onCancel={() => setConfirmNotifyOpen(false)}
            />
        </div>,
        document.body,
    );
}
