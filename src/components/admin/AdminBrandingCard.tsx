'use client';

import React, { useEffect, useState } from 'react';
import { Check, Loader2, Palette, Trash2, Upload } from 'lucide-react';
import { invalidateTenantBrandCache } from '@/lib/useTenantBranding';
import { useAuthStore } from '@/lib/authStore';

function syncAuthTenantSlug(academyId: string, slug: string) {
  if (!slug) return;
  useAuthStore.setState((state) => {
    if (!state.currentUser) return state;
    if (state.currentUser.academySlug === slug && state.currentUser.academyId === academyId) {
      return state;
    }
    return {
      currentUser: {
        ...state.currentUser,
        academyId,
        academySlug: slug,
      },
    };
  });
  try {
    if (slug === 'fuzion-academy') {
      window.sessionStorage.removeItem('fa_active_academy_slug');
    } else {
      window.sessionStorage.setItem('fa_active_academy_slug', slug);
    }
  } catch {
    // ignore storage errors
  }
}

interface BrandingPayload {
  academyId: string;
  slug: string;
  name: string;
  logoUrl: string | null;
  primaryHex: string;
  secondaryHex: string;
  textHex: string;
  canEditBranding: boolean;
}

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export default function AdminBrandingCard() {
  const [branding, setBranding] = useState<BrandingPayload | null>(null);
  const [logoUrl, setLogoUrl] = useState<string>('');
  const [primaryHex, setPrimaryHex] = useState('#0F5132');
  const [secondaryHex, setSecondaryHex] = useState('#082F1E');
  const [textHex, setTextHex] = useState('#141816');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/admin/branding?t=${Date.now()}`, {
      credentials: 'include',
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok || !active) return;
        const data = await res.json();
        const b = data?.branding as BrandingPayload | undefined;
        if (!b || !active) return;
        setBranding(b);
        setLogoUrl(b.logoUrl || '');
        setPrimaryHex(b.primaryHex || '#0F5132');
        setSecondaryHex(b.secondaryHex || '#082F1E');
        setTextHex(b.textHex || '#141816');
        syncAuthTenantSlug(b.academyId, b.slug);
        invalidateTenantBrandCache(b.slug);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (!branding || !branding.canEditBranding) {
    return null;
  }

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setStatusMsg(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/branding/logo', {
        method: 'POST',
        credentials: 'include',
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.url) {
        setStatusMsg({ type: 'err', text: data?.error || 'Could not upload logo.' });
        return;
      }
      setLogoUrl(data.url);
      // Automatically persist & apply uploaded logo immediately so sidebar/portal update live
      const patchRes = await fetch('/api/admin/branding', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          logoUrl: data.url,
          primaryHex: HEX_RE.test(primaryHex) ? primaryHex.toUpperCase() : undefined,
          secondaryHex: HEX_RE.test(secondaryHex) ? secondaryHex.toUpperCase() : undefined,
          textHex: HEX_RE.test(textHex) ? textHex.toUpperCase() : undefined,
        }),
      });
      const patchData = await patchRes.json().catch(() => ({}));
      if (patchRes.ok && patchData?.branding) {
        setBranding(patchData.branding);
        syncAuthTenantSlug(patchData.branding.academyId, patchData.branding.slug);
        invalidateTenantBrandCache(patchData.branding.slug);
        setStatusMsg({ type: 'ok', text: 'Logo uploaded and applied live!' });
      } else {
        setStatusMsg({
          type: 'ok',
          text: 'Logo uploaded. Click Save Branding to apply.',
        });
      }
    } catch {
      setStatusMsg({ type: 'err', text: 'Network error uploading logo.' });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSave = async () => {
    if (!HEX_RE.test(primaryHex) || !HEX_RE.test(secondaryHex) || !HEX_RE.test(textHex)) {
      setStatusMsg({ type: 'err', text: 'All colors must be valid #RRGGBB hex codes.' });
      return;
    }
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/admin/branding', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          logoUrl: logoUrl.trim() || null,
          primaryHex: primaryHex.toUpperCase(),
          secondaryHex: secondaryHex.toUpperCase(),
          textHex: textHex.toUpperCase(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusMsg({ type: 'err', text: data?.error || 'Failed to save branding.' });
        return;
      }
      setBranding(data.branding);
      syncAuthTenantSlug(data.branding.academyId, data.branding.slug);
      invalidateTenantBrandCache(data.branding.slug);
      setStatusMsg({ type: 'ok', text: 'Branding saved and applied live!' });
    } catch {
      setStatusMsg({ type: 'err', text: 'Network error saving branding.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      className="rounded-3xl border p-4 sm:p-5 space-y-4"
      style={{
        backgroundColor: 'var(--fernly-surface)',
        borderColor: 'var(--fernly-border)',
        color: 'var(--fernly-text)',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span
            className="w-9 h-9 rounded-xl text-white flex items-center justify-center shrink-0"
            style={{ backgroundColor: HEX_RE.test(primaryHex) ? primaryHex : '#0F5132' }}
          >
            <Palette className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-sm font-extrabold">White-Label Branding Studio</h2>
            <p className="text-[11px]" style={{ color: 'var(--fernly-text-muted)' }}>
              Customize your logo and exact hex colors across {branding.name}.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || uploading}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-white cursor-pointer disabled:opacity-60"
          style={{ backgroundColor: HEX_RE.test(primaryHex) ? primaryHex : '#0F5132' }}
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
          <span>{saving ? 'Saving...' : 'Save Branding'}</span>
        </button>
      </div>

      {statusMsg && (
        <div
          className={`rounded-xl px-3.5 py-2 text-xs font-semibold border ${
            statusMsg.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800/60 dark:text-emerald-200'
              : 'bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-950/40 dark:border-rose-800/60 dark:text-rose-200'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 items-center text-xs">
        {/* Logo */}
        <div className="flex items-center gap-3">
          <div
            className="w-12 h-12 rounded-xl border flex items-center justify-center overflow-hidden shrink-0"
            style={{
              backgroundColor: 'var(--fernly-canvas)',
              borderColor: 'var(--fernly-border)',
            }}
          >
            {logoUrl ? (
              <img src={logoUrl} alt={branding.name} className="w-10 h-10 object-contain" />
            ) : (
              <span className="font-extrabold text-[11px]">
                {branding.name.slice(0, 2).toUpperCase()}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <label
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border font-bold cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: 'var(--fernly-canvas)',
                borderColor: 'var(--fernly-border)',
              }}
            >
              {uploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>{uploading ? 'Uploading' : 'Upload Logo'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleUploadLogo}
                disabled={uploading}
                className="hidden"
              />
            </label>
            {logoUrl && (
              <button
                type="button"
                onClick={() => setLogoUrl('')}
                aria-label="Clear logo"
                className="p-1.5 rounded-lg border border-rose-200 text-rose-600 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Hex Pickers */}
        {(
          [
            { label: 'Primary Hex', value: primaryHex, setter: setPrimaryHex },
            { label: 'Secondary Hex', value: secondaryHex, setter: setSecondaryHex },
            { label: 'Text Hex', value: textHex, setter: setTextHex },
          ] as const
        ).map((field) => (
          <label key={field.label} className="space-y-1">
            <span className="font-bold block">{field.label}</span>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={HEX_RE.test(field.value) ? field.value : '#0F5132'}
                onChange={(e) => field.setter(e.target.value.toUpperCase())}
                className="w-9 h-9 rounded-lg border cursor-pointer bg-transparent shrink-0"
                style={{ borderColor: 'var(--fernly-border)' }}
              />
              <input
                type="text"
                maxLength={7}
                value={field.value}
                onChange={(e) => field.setter(e.target.value)}
                placeholder="#0F5132"
                className="w-full rounded-xl border px-3 py-2 font-mono text-xs uppercase"
                style={{
                  backgroundColor: 'var(--fernly-canvas)',
                  borderColor: 'var(--fernly-border)',
                  color: 'var(--fernly-text)',
                }}
              />
            </div>
          </label>
        ))}
      </div>
    </section>
  );
}
