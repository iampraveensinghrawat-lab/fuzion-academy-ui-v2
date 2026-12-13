'use client';

import React, { useRef, useState } from 'react';
import { Camera, Loader2 } from 'lucide-react';
import { useAuthStore } from '@/lib/authStore';

interface ProfilePhotoPickerProps {
  name: string;
  size?: 'sm' | 'md' | 'lg';
  showButton?: boolean;
  className?: string;
}

export default function ProfilePhotoPicker({
  name,
  size = 'md',
  showButton = false,
  className = '',
}: ProfilePhotoPickerProps) {
  const { currentUser } = useAuthStore();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const initials = (name || 'FA')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

  const sizeClasses =
    size === 'sm'
      ? 'w-7 h-7 text-[11px] rounded-full'
      : size === 'lg'
        ? 'w-14 h-14 text-base rounded-2xl'
        : 'w-11 h-11 text-sm rounded-2xl';

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type)) {
      setErrorMsg('Please select a JPG, PNG, or WEBP image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setErrorMsg('Image must be under 2 MB.');
      return;
    }

    setUploading(true);
    setErrorMsg(null);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/profile/avatar', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.avatar) {
        const msg =
          res.status === 401
            ? 'Session expired. Please Logout and Login again to save your photo.'
            : data.error || 'Could not update photo.';
        setErrorMsg(msg);
        return;
      }

      useAuthStore.setState((state) => ({
        currentUser: state.currentUser
          ? { ...state.currentUser, avatar: data.avatar }
          : null,
        accounts: state.accounts.map((acc) =>
          acc.id === state.currentUser?.id ||
          acc.email.toLowerCase() === state.currentUser?.email.toLowerCase()
            ? { ...acc, avatar: data.avatar }
            : acc
        ),
      }));
    } catch {
      setErrorMsg('Network error while uploading photo.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleFileChange}
      />

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        title="Click to update profile photo"
        aria-label="Update profile photo"
        className={`relative group overflow-hidden shrink-0 flex items-center justify-center font-extrabold cursor-pointer transition-opacity ${sizeClasses}`}
        style={{
          backgroundColor: 'var(--fernly-accent-soft, #ECFDF5)',
          color: 'var(--fernly-accent-text, #0F5132)',
        }}
      >
        {currentUser?.avatar ? (
          <img
            src={currentUser.avatar}
            alt={name}
            className="w-full h-full object-cover"
          />
        ) : (
          <span>{initials}</span>
        )}

        <span className="absolute inset-0 bg-black/45 text-white opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
          {uploading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Camera className="w-4 h-4" />
          )}
        </span>
      </button>

      {showButton && (
        <div className="flex flex-col items-start gap-0.5">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors hover:opacity-85 cursor-pointer"
            style={{
              borderColor: 'var(--fernly-border, #e2e8f0)',
              color: 'var(--fernly-text, inherit)',
            }}
          >
            {uploading ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Camera className="w-3 h-3" />
            )}
            <span>{uploading ? 'Uploading...' : 'Update Photo'}</span>
          </button>
          {errorMsg && (
            <span className="text-[10px] text-rose-500 font-medium">{errorMsg}</span>
          )}
        </div>
      )}
    </div>
  );
}
