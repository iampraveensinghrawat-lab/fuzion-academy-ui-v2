'use client';

import React, { useEffect, useState } from 'react';
import { ACADEMY_CONFIG } from '@/lib/academyConfig';
import { useModalEscape } from '@/lib/useModalEscape';
import {
  MessageSquare,
  X,
  Send,
  Sparkles,
  CheckCircle2,
  Phone,
  Loader2,
  Bot,
  CalendarCheck,
  AlertCircle,
} from 'lucide-react';

interface PublicEnquiryWidgetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type WidgetTab = 'form' | 'chat';

const COURSES = [
  'Spoken English',
  'Public Speaking',
  'Job Readiness',
  'IELTS Prep',
  'Soft Skills & Interview Prep',
] as const;

const BACKGROUNDS = [
  'Working Professional',
  'Job Seeker',
  'College Student',
  'Homemaker',
  'Entrepreneur',
] as const;

interface ChatMsg {
  id: string;
  sender: 'bot' | 'visitor';
  text: string;
  loggedId?: string;
}

function detectCourse(text: string): string {
  const lower = text.toLowerCase();
  if (lower.includes('ielts')) return 'IELTS Prep';
  if (lower.includes('public speaking') || lower.includes('stage')) return 'Public Speaking';
  if (lower.includes('job') || lower.includes('career') || lower.includes('placement')) {
    return 'Job Readiness';
  }
  if (lower.includes('interview') || lower.includes('soft skill')) {
    return 'Soft Skills & Interview Prep';
  }
  return 'Spoken English';
}

function extractName(text: string): string {
  const match = text.match(
    /(?:my name is|i am|i'm|this is)\s+([a-zA-Z]{2,20}(?:\s+[a-zA-Z]{2,20})?)/i
  );
  if (match && match[1]) {
    const candidate = match[1].trim();
    if (!/looking|interested|calling|from|for|a\s/i.test(candidate)) {
      return candidate
        .split(/\s+/)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
    }
  }
  return 'Website Visitor';
}

export default function PublicEnquiryWidget({ open, onOpenChange }: PublicEnquiryWidgetProps) {
  const [tab, setTab] = useState<WidgetTab>('form');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  useModalEscape(open, () => onOpenChange(false));

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onDrawerChange = (e: Event) => {
      const detail = (e as CustomEvent<{ open?: boolean }>).detail;
      setMobileDrawerOpen(Boolean(detail?.open));
    };
    window.addEventListener('fuzion-mobile-drawer', onDrawerChange);
    return () => window.removeEventListener('fuzion-mobile-drawer', onDrawerChange);
  }, []);

  // Form state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [course, setCourse] = useState<string>('Spoken English');
  const [background, setBackground] = useState<string>('College Student');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [submittedEnquiry, setSubmittedEnquiry] = useState<{
    id: string;
    name: string;
    course: string;
  } | null>(null);

  // Chat state
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: 'Hello! Welcome to Fuzion Academy. Ask about our Spoken English, IELTS, or Public Speaking batches — or share your 10-digit WhatsApp number to book a free demo class!',
    },
  ]);

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError('');
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10) {
      setFormError('Please enter a valid 10-digit phone or WhatsApp number.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          phone: digits.slice(-10),
          course,
          background,
          source: 'Website Form',
          status: 'New Enquiry',
          notes: notes.trim() || 'Requested free demo via Fuzion Academy website.',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        setFormError(data?.error || 'Could not submit your enquiry. Please try again.');
        return;
      }
      setSubmittedEnquiry({
        id: data.enquiry?.id || 'FZ-NEW',
        name: name.trim(),
        course,
      });
      setName('');
      setPhone('');
      setNotes('');
    } catch {
      setFormError(`Network error. Please try again or call ${ACADEMY_CONFIG.helpline}.`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleChatSend = async (preset?: string) => {
    const text = (preset ?? chatInput).trim();
    if (!text || chatSending) return;
    setChatSending(true);
    if (!preset) setChatInput('');

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: 'visitor', text },
    ]);

    const phoneMatch = text.match(/(?:\+?91[\s-]?)?([6-9]\d{9})\b/);
    const detectedCourse = detectCourse(text);
    const detectedName = extractName(text);

    let replyText = '';
    let loggedId: string | undefined;

    if (phoneMatch && phoneMatch[1]) {
      const mobile10 = phoneMatch[1];
      try {
        const res = await fetch('/api/enquiries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: detectedName,
            phone: mobile10,
            course: detectedCourse,
            background: 'College Student',
            source: 'Website AI Chat',
            status: 'New Enquiry',
            notes: `Website AI Chat message: "${text.slice(0, 180)}"`,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.success) {
          loggedId = data.enquiry?.id || 'Logged';
        }
      } catch {
        // fallback reply still shown
      }

      replyText = `Thank you, ${detectedName}! Your number (${mobile10}) has been registered for ${detectedCourse}. Our Fuzion Academy counselor will call you shortly with batch timings & a free demo invite.`;
    } else if (/fee|cost|price|charge/i.test(text)) {
      replyText =
        'Our fees are flexible with monthly installment plans for both Online and Pratap Vihar offline batches. Share your 10-digit WhatsApp number here and our counselor will send the full fee brochure!';
    } else if (/timing|batch|schedule|demo/i.test(text)) {
      replyText =
        'We run Morning (10:00 AM), Evening (6:00 PM / 7:30 PM), and Weekend Hybrid batches! Drop your 10-digit WhatsApp number to reserve a Free Demo session.';
    } else {
      replyText = `Great choice — ${detectedCourse} is one of our most popular small-group tracks! Please share your 10-digit WhatsApp number (e.g. 9876543210) so our admissions counselor can schedule your free demo.`;
    }

    setMessages((prev) => [
      ...prev,
      { id: `b-${Date.now() + 1}`, sender: 'bot', text: replyText, loggedId },
    ]);
    setChatSending(false);
  };

  return (
    <>
      {/* Floating Trigger Button (bottom-right, hidden while mobile drawer or modal is open) */}
      {!open && !mobileDrawerOpen && (
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          className="fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-40 inline-flex items-center gap-2 px-4 py-3 rounded-full text-white text-xs sm:text-sm font-bold shadow-lg hover:scale-[1.03] active:scale-[0.98] transition-transform cursor-pointer no-print"
          style={{ backgroundColor: 'var(--accent, #0F5132)' }}
          aria-label="Open Free Demo & Admissions Enquiry"
        >
          <MessageSquare className="w-4 h-4 shrink-0" />
          <span>Book Free Demo</span>
        </button>
      )}

      {/* Popover / Modal Widget */}
      {open && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) onOpenChange(false);
          }}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center sm:justify-end p-0 sm:p-6 no-print"
        >
          <div
            className="w-full sm:w-[410px] max-h-[88vh] rounded-t-3xl sm:rounded-3xl border shadow-2xl overflow-hidden flex flex-col animate-scale-in"
            style={{
              backgroundColor: 'var(--fernly-surface, #FFFFFF)',
              borderColor: 'var(--fernly-border, #E3E7E4)',
              color: 'var(--fernly-text, #131A15)',
            }}
          >
            {/* Header */}
            <div
              className="p-4 sm:p-5 text-white flex items-center justify-between gap-3"
              style={{
                background:
                  'linear-gradient(135deg, var(--accent, #0F5132) 0%, var(--accent-dark, #082F1E) 100%)',
              }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold leading-tight truncate">
                    Fuzion Academy Admissions
                  </h3>
                  <p className="text-[11px] text-white/80 truncate">
                    Book a Free Demo • Live CRM Connected
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Close enquiry widget"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mode Switcher */}
            <div
              className="p-2 border-b grid grid-cols-2 gap-1.5"
              style={{
                backgroundColor: 'var(--fernly-canvas, #F5F6F5)',
                borderColor: 'var(--fernly-border, #E3E7E4)',
              }}
            >
              <button
                type="button"
                onClick={() => setTab('form')}
                className={`py-2 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  tab === 'form' ? 'text-white shadow-xs' : 'hover:opacity-80'
                }`}
                style={
                  tab === 'form'
                    ? { backgroundColor: 'var(--accent, #0F5132)' }
                    : { color: 'var(--fernly-text-muted, #646D67)' }
                }
              >
                <CalendarCheck className="w-3.5 h-3.5" />
                <span>Book Free Demo</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('chat')}
                className={`py-2 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  tab === 'chat' ? 'text-white shadow-xs' : 'hover:opacity-80'
                }`}
                style={
                  tab === 'chat'
                    ? { backgroundColor: 'var(--accent, #0F5132)' }
                    : { color: 'var(--fernly-text-muted, #646D67)' }
                }
              >
                <Bot className="w-3.5 h-3.5" />
                <span>AI Admissions Chat</span>
              </button>
            </div>

            {/* Body */}
            {tab === 'form' ? (
              <div className="p-5 overflow-y-auto space-y-4">
                {submittedEnquiry ? (
                  <div className="py-4 text-center space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                      <CheckCircle2 className="w-6 h-6" />
                    </div>
                    <h4 className="text-base font-bold">Demo Request Received!</h4>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--fernly-text-muted)' }}>
                      Thank you, <strong>{submittedEnquiry.name}</strong>! Your enquiry (
                      <span className="font-mono font-bold">{submittedEnquiry.id}</span>) for{' '}
                      <strong>{submittedEnquiry.course}</strong> has been logged in our Admissions CRM.
                      Our counselor will contact you shortly.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                      <a
                        href={ACADEMY_CONFIG.helplineTel}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-white"
                        style={{ backgroundColor: 'var(--accent, #0F5132)' }}
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Call {ACADEMY_CONFIG.helpline}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => setSubmittedEnquiry(null)}
                        className="px-4 py-2 rounded-full border text-xs font-semibold cursor-pointer"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                        }}
                      >
                        Submit Another
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleFormSubmit} className="space-y-3 text-xs">
                    {formError && (
                      <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/25 text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{formError}</span>
                      </div>
                    )}

                    <div>
                      <label className="block font-bold mb-1" style={{ color: 'var(--fernly-text-muted)' }}>
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Rohan Verma"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border focus:outline-none"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                        }}
                      />
                    </div>

                    <div>
                      <label className="block font-bold mb-1" style={{ color: 'var(--fernly-text-muted)' }}>
                        Phone / WhatsApp Number *
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="10-digit mobile number"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border focus:outline-none tabular-nums"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                        }}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block font-bold mb-1" style={{ color: 'var(--fernly-text-muted)' }}>
                          Course Interest
                        </label>
                        <select
                          value={course}
                          onChange={(e) => setCourse(e.target.value)}
                          className="w-full px-2.5 py-2.5 rounded-xl border font-semibold focus:outline-none cursor-pointer"
                          style={{
                            backgroundColor: 'var(--fernly-canvas)',
                            borderColor: 'var(--fernly-border)',
                          }}
                        >
                          {COURSES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold mb-1" style={{ color: 'var(--fernly-text-muted)' }}>
                          Background
                        </label>
                        <select
                          value={background}
                          onChange={(e) => setBackground(e.target.value)}
                          className="w-full px-2.5 py-2.5 rounded-xl border font-semibold focus:outline-none cursor-pointer"
                          style={{
                            backgroundColor: 'var(--fernly-canvas)',
                            borderColor: 'var(--fernly-border)',
                          }}
                        >
                          {BACKGROUNDS.map((bg) => (
                            <option key={bg} value={bg}>
                              {bg}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold mb-1" style={{ color: 'var(--fernly-text-muted)' }}>
                        Preferred Timing / Query (Optional)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Evening online batch or Pratap Vihar center"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border focus:outline-none"
                        style={{
                          backgroundColor: 'var(--fernly-canvas)',
                          borderColor: 'var(--fernly-border)',
                        }}
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-2.5 rounded-xl text-white font-bold text-xs inline-flex items-center justify-center gap-2 shadow-xs hover:opacity-95 disabled:opacity-50 cursor-pointer"
                      style={{ backgroundColor: 'var(--accent, #0F5132)' }}
                    >
                      {submitting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CalendarCheck className="w-4 h-4" />
                      )}
                      <span>{submitting ? 'Booking Free Demo...' : 'Book My Free Demo Class'}</span>
                    </button>

                    <p className="text-[11px] text-center pt-1" style={{ color: 'var(--fernly-text-muted)' }}>
                      Or call directly:{' '}
                      <a href={ACADEMY_CONFIG.helplineTel} className="font-bold underline">
                        {ACADEMY_CONFIG.helpline}
                      </a>
                    </p>
                  </form>
                )}
              </div>
            ) : (
              <div className="flex flex-col flex-1 min-h-[340px] max-h-[460px]">
                {/* Chat Messages */}
                <div
                  className="flex-1 p-4 overflow-y-auto space-y-2.5 text-xs"
                  style={{ backgroundColor: 'var(--fernly-canvas, #F5F6F5)' }}
                >
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex flex-col ${m.sender === 'visitor' ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl leading-relaxed ${
                          m.sender === 'visitor' ? 'text-white' : 'border'
                        }`}
                        style={
                          m.sender === 'visitor'
                            ? { backgroundColor: 'var(--accent, #0F5132)' }
                            : {
                                backgroundColor: 'var(--fernly-surface, #FFFFFF)',
                                borderColor: 'var(--fernly-border, #E3E7E4)',
                              }
                        }
                      >
                        {m.text}
                      </div>
                      {m.loggedId && (
                        <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="w-3 h-3" />
                          Saved to Admissions CRM ({m.loggedId})
                        </span>
                      )}
                    </div>
                  ))}
                </div>

                {/* Quick Chips */}
                <div
                  className="px-3 py-2 border-t flex flex-wrap gap-1.5"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  {['Spoken English batches?', 'Fee structure?', 'IELTS Prep'].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => handleChatSend(chip)}
                      className="px-2.5 py-1 rounded-full border text-[10px] font-semibold hover:opacity-80 cursor-pointer"
                      style={{
                        backgroundColor: 'var(--fernly-canvas)',
                        borderColor: 'var(--fernly-border)',
                      }}
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                {/* Input */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleChatSend();
                  }}
                  className="p-3 border-t flex items-center gap-2"
                  style={{
                    backgroundColor: 'var(--fernly-surface)',
                    borderColor: 'var(--fernly-border)',
                  }}
                >
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Ask a question or share 10-digit number..."
                    className="flex-1 px-3 py-2 rounded-xl border text-xs focus:outline-none"
                    style={{
                      backgroundColor: 'var(--fernly-canvas)',
                      borderColor: 'var(--fernly-border)',
                    }}
                  />
                  <button
                    type="submit"
                    disabled={chatSending || !chatInput.trim()}
                    className="p-2.5 rounded-xl text-white disabled:opacity-45 cursor-pointer"
                    style={{ backgroundColor: 'var(--accent, #0F5132)' }}
                    aria-label="Send message"
                  >
                    {chatSending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
