'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Award, Check, Download, Share2, Sparkles, X } from 'lucide-react';
import { getAcademyInitials, useTenantBranding } from '@/lib/useTenantBranding';
import { getAcademyCodePrefix } from '@/lib/academyUserIds';
import { buildAcademyPublicUrl } from '@/lib/certificateUtils';
import { useModalEscape } from '@/lib/useModalEscape';

const CARD_WIDTH = 1080;
const CARD_HEIGHT = 1920;

const FONT_STACK =
  '"Plus Jakarta Sans", "Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

const MILESTONE_BADGES = [
  'Speaking Milestone',
  'Streak Champion',
  'XP Achiever',
] as const;

export interface ShareAchievementModalProps {
  isOpen: boolean;
  onClose: () => void;
  variant?: 'milestone' | 'certificate';
  badgeLabel?: string;
  studentName: string;
  cefrLevel?: string;
  xp?: number;
  level?: number;
  streak?: number;
  batch?: string;
  certificateTitle?: string;
  certificateId?: string;
  issuedDate?: string;
  gradeLabel?: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (!clean) return [];

  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        if (lines.length === maxLines) {
          let last = lines[maxLines - 1];
          while (last.length > 0 && ctx.measureText(`${last}…`).width > maxWidth) {
            last = last.slice(0, -1).trimEnd();
          }
          lines[maxLines - 1] = `${last}…`;
          return lines;
        }
      }
      current = word;
    }
  }

  if (current) {
    if (lines.length < maxLines) {
      lines.push(current);
    } else {
      let last = lines[maxLines - 1];
      while (last.length > 0 && ctx.measureText(`${last}…`).width > maxWidth) {
        last = last.slice(0, -1).trimEnd();
      }
      lines[maxLines - 1] = `${last}…`;
    }
  }

  return lines;
}

function drawSpacedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  y: number,
  letterSpacing: number
) {
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((sum, w) => sum + w, 0) + Math.max(0, chars.length - 1) * letterSpacing;
  let cursor = centerX - totalWidth / 2;

  ctx.save();
  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cursor, y);
    cursor += widths[i] + letterSpacing;
  }
  ctx.restore();
}

function drawDiamondDivider(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  y: number,
  halfSpan: number
) {
  ctx.save();
  const leftGrad = ctx.createLinearGradient(centerX - halfSpan, y, centerX - 18, y);
  leftGrad.addColorStop(0, 'rgba(212, 175, 55, 0)');
  leftGrad.addColorStop(1, 'rgba(212, 175, 55, 0.75)');
  ctx.strokeStyle = leftGrad;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(centerX - halfSpan, y);
  ctx.lineTo(centerX - 18, y);
  ctx.stroke();

  const rightGrad = ctx.createLinearGradient(centerX + 18, y, centerX + halfSpan, y);
  rightGrad.addColorStop(0, 'rgba(212, 175, 55, 0.75)');
  rightGrad.addColorStop(1, 'rgba(212, 175, 55, 0)');
  ctx.strokeStyle = rightGrad;
  ctx.beginPath();
  ctx.moveTo(centerX + 18, y);
  ctx.lineTo(centerX + halfSpan, y);
  ctx.stroke();

  ctx.fillStyle = '#E6C86E';
  ctx.translate(centerX, y);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-6, -6, 12, 12);
  ctx.restore();
}

function renderStoryCard(
  ctx: CanvasRenderingContext2D,
  opts: {
    variant: 'milestone' | 'certificate';
    badgeLabel: string;
    studentName: string;
    cefrLevel: string;
    xp: number;
    level: number;
    streak: number;
    batch: string;
    certificateTitle: string;
    certificateId: string;
    issuedDate: string;
    gradeLabel: string;
    logoImage: HTMLImageElement | null;
    academyName: string;
    academyTagline: string;
    academyInitials: string;
    founderName: string;
    location: string;
    helpline: string;
    publicUrl: string;
    primaryHex: string;
    secondaryHex: string;
  }
) {
  const cx = CARD_WIDTH / 2;

  ctx.clearRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // 1. Dynamic academy brand gradient background
  const bg = ctx.createLinearGradient(0, 0, CARD_WIDTH * 0.4, CARD_HEIGHT);
  bg.addColorStop(0, opts.primaryHex || '#0F5132');
  bg.addColorStop(0.55, opts.secondaryHex || '#082F1E');
  bg.addColorStop(1, '#07130E');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Soft ambient light glows
  const topGlow = ctx.createRadialGradient(cx, 260, 20, cx, 260, 620);
  topGlow.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
  topGlow.addColorStop(0.55, 'rgba(255, 255, 255, 0.05)');
  topGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, CARD_WIDTH, 960);

  const bottomGlow = ctx.createRadialGradient(CARD_WIDTH * 0.18, CARD_HEIGHT - 220, 10, CARD_WIDTH * 0.18, CARD_HEIGHT - 220, 520);
  bottomGlow.addColorStop(0, 'rgba(212, 175, 55, 0.10)');
  bottomGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = bottomGlow;
  ctx.fillRect(0, 960, CARD_WIDTH, 960);

  // 2. Subtle concentric contour rings
  ctx.save();
  const topRings = [140, 220, 310, 410, 520, 640];
  topRings.forEach((radius, idx) => {
    ctx.beginPath();
    ctx.arc(CARD_WIDTH + 40, 140, radius, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(167, 243, 208, ${Math.max(0.03, 0.12 - idx * 0.015)})`;
    ctx.lineWidth = idx < 2 ? 2.2 : 1.6;
    ctx.stroke();
  });

  const bottomRings = [130, 220, 320, 430, 550];
  bottomRings.forEach((radius, idx) => {
    ctx.beginPath();
    ctx.arc(-60, CARD_HEIGHT - 120, radius, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(167, 243, 208, ${Math.max(0.03, 0.10 - idx * 0.014)})`;
    ctx.lineWidth = idx < 2 ? 2 : 1.5;
    ctx.stroke();
  });

  // Gentle centered halo ring behind emblem
  [112, 154, 198].forEach((radius, idx) => {
    ctx.beginPath();
    ctx.arc(cx, 250, radius, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(230, 200, 110, ${0.14 - idx * 0.035})`;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });
  ctx.restore();

  // Outer refined editorial frame
  ctx.save();
  drawRoundedRect(ctx, 50, 50, CARD_WIDTH - 100, CARD_HEIGHT - 100, 48);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.13)';
  ctx.lineWidth = 2;
  ctx.stroke();

  drawRoundedRect(ctx, 68, 68, CARD_WIDTH - 136, CARD_HEIGHT - 136, 38);
  ctx.strokeStyle = 'rgba(230, 200, 110, 0.16)';
  ctx.lineWidth = 1.25;
  ctx.stroke();
  ctx.restore();

  // 3. Brand Emblem & Header
  const emblemY = 250;
  const emblemR = 80;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, emblemY, emblemR + 6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(230, 200, 110, 0.22)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, emblemY, emblemR, 0, Math.PI * 2);
  ctx.save();
  ctx.clip();
  if (opts.logoImage && opts.logoImage.complete && opts.logoImage.naturalWidth > 0) {
    ctx.drawImage(
      opts.logoImage,
      cx - emblemR,
      emblemY - emblemR,
      emblemR * 2,
      emblemR * 2
    );
  } else {
    const embGrad = ctx.createLinearGradient(cx - emblemR, emblemY - emblemR, cx + emblemR, emblemY + emblemR);
    embGrad.addColorStop(0, opts.primaryHex || '#0F5132');
    embGrad.addColorStop(1, opts.secondaryHex || '#082F1E');
    ctx.fillStyle = embGrad;
    ctx.fillRect(cx - emblemR, emblemY - emblemR, emblemR * 2, emblemR * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 58px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.academyInitials || 'AC', cx, emblemY + 3);
  }
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, emblemY, emblemR, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(230, 200, 110, 0.72)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 38px ${FONT_STACK}`;
  drawSpacedText(ctx, (opts.academyName || 'Learning Portal').toUpperCase(), cx, 396, 6);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.font = `500 22px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  const taglineLines = wrapTextLines(ctx, opts.academyTagline || '', 820, 2);
  taglineLines.forEach((line, i) => {
    ctx.fillText(line, cx, 438 + i * 30);
  });

  // 4. Achievement Badge / Pill
  const pillY = 530;
  const pillText = opts.badgeLabel.toUpperCase();
  ctx.font = `700 24px ${FONT_STACK}`;
  const pillTextW = ctx.measureText(pillText).width + pillText.length * 3;
  const pillW = Math.min(820, Math.max(360, pillTextW + 104));
  const pillH = 68;

  ctx.save();
  drawRoundedRect(ctx, cx - pillW / 2, pillY, pillW, pillH, pillH / 2);
  ctx.fillStyle = 'rgba(167, 243, 208, 0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(167, 243, 208, 0.52)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Small gold dot / star accent inside pill
  ctx.fillStyle = '#E6C86E';
  ctx.beginPath();
  ctx.arc(cx - pillW / 2 + 38, pillY + pillH / 2, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#D1FAE5';
  ctx.textBaseline = 'middle';
  drawSpacedText(ctx, pillText, cx + 12, pillY + pillH / 2 + 1, 3);
  ctx.restore();

  // 5. Recipient Name
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = `500 30px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.fillText(
    opts.variant === 'certificate' ? 'This officially certifies that' : 'Spotlight achievement for',
    cx,
    680
  );

  const safeName = opts.studentName.trim() || 'Academy Learner';
  let nameFontSize = 84;
  ctx.font = `800 ${nameFontSize}px ${FONT_STACK}`;
  while (nameFontSize > 52 && ctx.measureText(safeName).width > 860) {
    nameFontSize -= 4;
    ctx.font = `800 ${nameFontSize}px ${FONT_STACK}`;
  }
  const nameLines = wrapTextLines(ctx, safeName, 860, 2);
  ctx.fillStyle = '#FFFFFF';
  const nameStartY = nameLines.length > 1 ? 776 : 792;
  const nameLineHeight = nameFontSize * 1.12;
  nameLines.forEach((line, i) => {
    ctx.fillText(line, cx, nameStartY + i * nameLineHeight);
  });

  const dividerY = nameLines.length > 1 ? 776 + nameLineHeight + 52 : 856;
  drawDiamondDivider(ctx, cx, dividerY, 260);

  // 6. Mode-specific Details
  if (opts.variant === 'certificate') {
    // Certificate Card Surface
    const cardX = 110;
    const cardY = dividerY + 62;
    const cardW = CARD_WIDTH - 220;
    const cardH = 540;

    ctx.save();
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(230, 200, 110, 0.32)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(209, 250, 229, 0.78)';
    ctx.font = `600 24px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.fillText('has successfully completed', cx, cardY + 68);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 42px ${FONT_STACK}`;
    const titleLines = wrapTextLines(ctx, opts.certificateTitle, cardW - 90, 3);
    titleLines.forEach((line, i) => {
      ctx.fillText(line, cx, cardY + 132 + i * 54);
    });

    // CEFR + Grade dual badges
    const metaRowY = cardY + 318;
    const halfW = (cardW - 108) / 2;

    // CEFR Box
    ctx.save();
    drawRoundedRect(ctx, cardX + 42, metaRowY, halfW, 134, 24);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(209, 250, 229, 0.75)';
    ctx.font = `600 20px ${FONT_STACK}`;
    ctx.fillText('CEFR PROFICIENCY', cardX + 42 + halfW / 2, metaRowY + 46);
    ctx.fillStyle = '#E6C86E';
    ctx.font = `800 34px ${FONT_STACK}`;
    const cefrShort = wrapTextLines(ctx, opts.cefrLevel || 'B1 Intermediate', halfW - 30, 1)[0] || 'B1';
    ctx.fillText(cefrShort, cardX + 42 + halfW / 2, metaRowY + 96);

    // Grade Box
    const gradeX = cardX + 42 + halfW + 24;
    ctx.save();
    drawRoundedRect(ctx, gradeX, metaRowY, halfW, 134, 24);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(209, 250, 229, 0.75)';
    ctx.font = `600 20px ${FONT_STACK}`;
    ctx.fillText('STANDING', gradeX + halfW / 2, metaRowY + 46);
    ctx.fillStyle = '#6EE7B7';
    ctx.font = `800 32px ${FONT_STACK}`;
    ctx.fillText(
      opts.gradeLabel.replace(/^Grade:\s*/i, '') || 'Distinction',
      gradeX + halfW / 2,
      metaRowY + 96
    );

    // Certificate ID & Issued strip below card
    const certMetaY = cardY + cardH + 62;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.font = `700 28px ${FONT_STACK}`;
    ctx.fillText(`Certificate ID: ${opts.certificateId}`, cx, certMetaY);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.font = `500 24px ${FONT_STACK}`;
    ctx.fillText(
      `Issued ${opts.issuedDate}  •  Verified by ${opts.founderName || 'Academy Director'}`,
      cx,
      certMetaY + 44
    );
  } else {
    // Milestone 2x2 Stat Grid
    ctx.fillStyle = 'rgba(209, 250, 229, 0.82)';
    ctx.font = `500 29px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.fillText('building confident Spoken English & fluency every day', cx, dividerY + 62);

    const gridX = 110;
    const gridY = dividerY + 124;
    const gap = 28;
    const cellW = (CARD_WIDTH - gridX * 2 - gap) / 2;
    const cellH = 228;

    const cefrParts = (opts.cefrLevel || 'B1 Intermediate').trim().split(/\s+/);
    const cefrCode = cefrParts[0] || 'B1';
    const cefrSub = cefrParts.slice(1).join(' ') || 'Proficiency Track';

    const stats = [
      {
        label: 'CEFR LEVEL',
        value: cefrCode,
        sub: cefrSub,
        accent: '#E6C86E',
      },
      {
        label: 'TOTAL XP',
        value: `${Math.max(0, Math.round(opts.xp)).toLocaleString()} XP`,
        sub: `Level ${Math.max(1, opts.level)} Learner`,
        accent: '#FFFFFF',
      },
      {
        label: 'DAILY STREAK',
        value: `${Math.max(0, Math.round(opts.streak))} ${opts.streak === 1 ? 'Day' : 'Days'}`,
        sub: 'Consistent practice',
        accent: '#6EE7B7',
      },
      {
        label: 'ACTIVE BATCH',
        value: opts.batch || 'Spoken English',
        sub: 'Hybrid Learning Cohort',
        accent: '#FFFFFF',
      },
    ];

    stats.forEach((stat, index) => {
      const col = index % 2;
      const row = Math.floor(index / 2);
      const x = gridX + col * (cellW + gap);
      const y = gridY + row * (cellH + gap);

      ctx.save();
      drawRoundedRect(ctx, x, y, cellW, cellH, 32);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.075)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      const cellCx = x + cellW / 2;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(209, 250, 229, 0.72)';
      ctx.font = `700 21px ${FONT_STACK}`;
      drawSpacedText(ctx, stat.label, cellCx, y + 60, 2.5);

      let valueFont = 56;
      ctx.font = `800 ${valueFont}px ${FONT_STACK}`;
      while (valueFont > 34 && ctx.measureText(stat.value).width > cellW - 56) {
        valueFont -= 3;
        ctx.font = `800 ${valueFont}px ${FONT_STACK}`;
      }
      ctx.fillStyle = stat.accent;
      ctx.fillText(stat.value, cellCx, y + 132);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.font = `500 22px ${FONT_STACK}`;
      const subText = wrapTextLines(ctx, stat.sub, cellW - 48, 1)[0] || '';
      ctx.fillText(subText, cellCx, y + 184);
    });

    // Subtle encouraging tag below grid
    const noteY = gridY + cellH * 2 + gap + 72;
    ctx.save();
    drawRoundedRect(ctx, cx - 350, noteY - 34, 700, 62, 31);
    ctx.fillStyle = 'rgba(15, 81, 50, 0.55)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(167, 243, 208, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(236, 253, 245, 0.92)';
    ctx.font = `600 24px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.fillText('“Consistency turns practice into fluency.”', cx, noteY + 5);
  }

  // 7. Footer Branding
  const footerRuleY = CARD_HEIGHT - 224;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(110, footerRuleY);
  ctx.lineTo(CARD_WIDTH - 110, footerRuleY);
  ctx.stroke();
  ctx.restore();

  const footerParts = [opts.academyName, opts.location, opts.helpline]
    .map((p) => (p || '').trim())
    .filter(Boolean);
  const footerPrimary = footerParts.join(' • ');
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.font = `700 25px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  const footerLines = wrapTextLines(ctx, footerPrimary, CARD_WIDTH - 180, 2);
  const footerStartY = footerLines.length > 1 ? footerRuleY + 58 : footerRuleY + 72;
  footerLines.forEach((line, i) => {
    ctx.fillText(line, cx, footerStartY + i * 36);
  });

  ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
  ctx.font = `500 21px ${FONT_STACK}`;
  ctx.fillText(opts.publicUrl, cx, CARD_HEIGHT - 96);
}

export default function ShareAchievementModal({
  isOpen,
  onClose,
  variant = 'milestone',
  badgeLabel,
  studentName,
  cefrLevel = 'B1 Intermediate',
  xp = 0,
  level = 1,
  streak = 0,
  batch = 'Spoken English',
  certificateTitle = 'Spoken English, Fluency & Professional Soft Skills',
  certificateId,
  issuedDate,
  gradeLabel = 'Grade: Distinction',
}: ShareAchievementModalProps) {
  const brand = useTenantBranding();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const logoRef = useRef<HTMLImageElement | null>(null);
  const [logoLoaded, setLogoLoaded] = useState(false);
  const [selectedBadge, setSelectedBadge] = useState<string>(
    badgeLabel || (variant === 'certificate' ? 'Certificate Earned' : MILESTONE_BADGES[0])
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSharing, setIsSharing] = useState(false);
  const [canShareFile, setCanShareFile] = useState(false);

  const effectiveCertificateId = useMemo(() => {
    if (certificateId && certificateId.trim()) return certificateId.trim();
    const prefix = getAcademyCodePrefix(brand.name);
    return `${prefix}-CERT-${new Date().getFullYear()}-101`;
  }, [certificateId, brand.name]);

  const effectiveIssuedDate = useMemo(() => {
    if (issuedDate && issuedDate.trim()) return issuedDate.trim();
    return new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  }, [issuedDate]);

  const publicUrl = useMemo(() => buildAcademyPublicUrl(brand.slug), [brand.slug]);
  const academyInitials = useMemo(() => getAcademyInitials(brand.name), [brand.name]);
  const primaryHex = brand.primaryHex || '#0F5132';
  const secondaryHex = brand.secondaryHex || '#082F1E';
  const directorName = brand.founderName?.trim() || 'Academy Director';

  useModalEscape(isOpen, onClose);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedBadge(
      badgeLabel || (variant === 'certificate' ? 'Certificate Earned' : MILESTONE_BADGES[0])
    );
    setStatusMessage(null);
  }, [isOpen, badgeLabel, variant]);

  useEffect(() => {
    if (!isOpen || typeof navigator === 'undefined') return;
    if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
      setCanShareFile(false);
      return;
    }
    try {
      const probe = new File([''], 'card.png', { type: 'image/png' });
      setCanShareFile(navigator.canShare({ files: [probe] }));
    } catch {
      setCanShareFile(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    if (!brand.logoUrl) {
      logoRef.current = null;
      setLogoLoaded(false);
      return;
    }
    let active = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!active) return;
      logoRef.current = img;
      setLogoLoaded(true);
    };
    img.onerror = () => {
      if (!active) return;
      logoRef.current = null;
      setLogoLoaded(false);
    };
    img.src = brand.logoUrl;
    return () => {
      active = false;
    };
  }, [isOpen, brand.logoUrl]);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    renderStoryCard(ctx, {
      variant,
      badgeLabel: selectedBadge,
      studentName,
      cefrLevel,
      xp,
      level,
      streak,
      batch,
      certificateTitle,
      certificateId: effectiveCertificateId,
      issuedDate: effectiveIssuedDate,
      gradeLabel,
      logoImage: logoLoaded ? logoRef.current : null,
      academyName: brand.name,
      academyTagline: brand.tagline,
      academyInitials,
      founderName: directorName,
      location: brand.location || '',
      helpline: brand.helpline || '',
      publicUrl,
      primaryHex,
      secondaryHex,
    });
  }, [
    variant,
    selectedBadge,
    studentName,
    cefrLevel,
    xp,
    level,
    streak,
    batch,
    certificateTitle,
    effectiveCertificateId,
    effectiveIssuedDate,
    gradeLabel,
    logoLoaded,
    brand.name,
    brand.tagline,
    brand.location,
    brand.helpline,
    academyInitials,
    directorName,
    publicUrl,
    primaryHex,
    secondaryHex,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    redraw();
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      let active = true;
      document.fonts.ready.then(() => {
        if (active) redraw();
      });
      return () => {
        active = false;
      };
    }
  }, [isOpen, redraw]);

  const fileName = useMemo(() => {
    const brandPrefix = (brand.slug || 'academy')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24);
    const slug = (variant === 'certificate' ? effectiveCertificateId : studentName)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
    return `${brandPrefix || 'academy'}-${variant}-${slug || 'story'}.png`;
  }, [brand.slug, variant, effectiveCertificateId, studentName]);

  const shareText = useMemo(() => {
    const contactTail = [brand.location, brand.helpline, publicUrl].filter(Boolean).join(' • ');
    if (variant === 'certificate') {
      return `Proud to share my ${certificateTitle} certificate (${cefrLevel}) from ${brand.name}! Certificate ID: ${effectiveCertificateId}.${contactTail ? ` ${contactTail}` : ''}`;
    }
    return `Celebrating my ${selectedBadge} at ${brand.name}! ${cefrLevel} • ${xp.toLocaleString()} XP • ${streak}-day streak (${batch}).${contactTail ? ` ${contactTail}` : ''}`;
  }, [
    variant,
    certificateTitle,
    cefrLevel,
    effectiveCertificateId,
    selectedBadge,
    xp,
    streak,
    batch,
    brand.name,
    brand.location,
    brand.helpline,
    publicUrl,
  ]);

  const whatsappFallbackUrl = useMemo(
    () => `https://wa.me/?text=${encodeURIComponent(shareText)}`,
    [shareText]
  );

  const exportBlob = (): Promise<Blob | null> => {
    const canvas = canvasRef.current;
    if (!canvas) return Promise.resolve(null);
    return new Promise((resolve) => {
      try {
        canvas.toBlob((blob) => resolve(blob), 'image/png', 1);
      } catch {
        resolve(null);
      }
    });
  };

  const handleDownload = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const blob = await exportBlob();
    if (blob) {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } else {
      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
    setStatusMessage('PNG downloaded (1080×1920). Ready to post!');
  };

  const handleNativeShare = async () => {
    if (isSharing) return;
    setIsSharing(true);
    setStatusMessage(null);
    try {
      const blob = await exportBlob();
      if (blob && typeof navigator.share === 'function') {
        const file = new File([blob], fileName, { type: 'image/png' });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: `${brand.name} — ${selectedBadge}`,
            text: shareText,
          });
          setStatusMessage('Card shared successfully!');
          return;
        }
      }
      window.open(whatsappFallbackUrl, '_blank', 'noopener,noreferrer');
      setStatusMessage('Opening WhatsApp… download the PNG to attach it to your Status.');
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      window.open(whatsappFallbackUrl, '_blank', 'noopener,noreferrer');
      setStatusMessage('Opening WhatsApp… download the PNG to attach it to your Status.');
    } finally {
      setIsSharing(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share Achievement Story Card"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-5 no-print"
    >
      <div className="bg-white dark:bg-[#131715] border border-slate-200/80 dark:border-white/10 rounded-3xl shadow-2xl max-w-2xl w-full max-h-[94vh] overflow-y-auto flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 text-white"
              style={{
                background: `linear-gradient(135deg, ${primaryHex} 0%, ${secondaryHex} 100%)`,
              }}
            >
              {variant === 'certificate' ? (
                <Award className="w-5 h-5" />
              ) : (
                <Sparkles className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                {variant === 'certificate' ? 'Share Certificate Card' : 'Share Achievement Card'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                9:16 Story (1080×1920) &bull; WhatsApp Status &amp; Instagram Story
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Share Card"
            className="w-9 h-9 rounded-full border border-slate-200 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 dark:text-slate-300 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Badge switcher for milestone cards */}
        {variant === 'milestone' && (
          <div className="px-5 pt-4 flex flex-wrap items-center justify-center gap-2">
            {MILESTONE_BADGES.map((label) => {
              const active = selectedBadge === label;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setSelectedBadge(label)}
                  style={
                    active
                      ? { backgroundColor: primaryHex, borderColor: primaryHex }
                      : undefined
                  }
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                    active
                      ? 'text-white shadow-xs'
                      : 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-emerald-600/50'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}

        {/* Live 9:16 Canvas Preview */}
        <div className="px-5 py-5 flex items-center justify-center bg-[#F7F6F3] dark:bg-[#0B0E0D] mt-4 mx-5 rounded-2xl border border-slate-200/70 dark:border-white/10">
          <canvas
            ref={canvasRef}
            width={CARD_WIDTH}
            height={CARD_HEIGHT}
            aria-label={`${brand.name} shareable achievement card preview for ${studentName}`}
            className="aspect-[9/16] h-[52vh] max-h-[500px] w-auto max-w-full rounded-2xl shadow-2xl border border-black/15"
          />
        </div>

        {/* Status feedback */}
        {statusMessage && (
          <div className="mx-5 mt-3 px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-700/40 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Actions */}
        <div className="p-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleDownload}
            className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full text-sm font-bold text-white shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
            style={{
              background: `linear-gradient(135deg, ${primaryHex} 0%, ${secondaryHex} 100%)`,
            }}
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Download PNG</span>
          </button>

          {canShareFile ? (
            <button
              type="button"
              disabled={isSharing}
              onClick={handleNativeShare}
              className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#25D366] hover:bg-[#1ebe5a] text-[#052E16] text-sm font-bold shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span>{isSharing ? 'Preparing…' : 'Share on WhatsApp'}</span>
            </button>
          ) : (
            <a
              href={whatsappFallbackUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                setStatusMessage(
                  'Opening WhatsApp… download the PNG first if you want to post the image to Status.'
                )
              }
              className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#25D366] hover:bg-[#1ebe5a] text-[#052E16] text-sm font-bold shadow-sm transition-colors"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span>Share on WhatsApp</span>
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
