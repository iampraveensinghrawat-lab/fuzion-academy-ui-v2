'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  HelpCircle,
  MessageSquare,
  Send,
  UserPlus,
  Users,
} from 'lucide-react';
import { Badge } from '@/components/marketing/ui/Badge';
import { FinalCtaBanner } from '@/components/marketing/ui/FinalCtaBanner';

interface Lead {
  id: string;
  name: string;
  level: string;
  batch: string;
  stage: 'New' | 'Demo Booked' | 'Fee Pending' | 'Enrolled';
}

const INITIAL_LEADS: Lead[] = [
  { id: 'L-1', name: 'Ananya Iyer', level: 'CEFR B1', batch: 'IELTS Evening', stage: 'Fee Pending' },
  { id: 'L-2', name: 'Rohan Verma', level: 'CEFR A2', batch: 'Spoken English Morning', stage: 'Demo Booked' },
  { id: 'L-3', name: 'Sneha Patel', level: 'CEFR B2', batch: 'Interview Mastery', stage: 'New' },
];

const TEMPLATES = [
  {
    id: 'demo',
    label: 'Demo Invite',
    build: (l: Lead) =>
      `Hi ${l.name}! Thanks for taking our free level test (${l.level}). Your demo seat for ${l.batch} is ready today at 6:00 PM. Reply YES to confirm!`,
  },
  {
    id: 'fee',
    label: 'Direct UPI Fee Link',
    build: (l: Lead) =>
      `Hi ${l.name}, welcome to ${l.batch}. Pay directly via our 0% fee UPI QR to activate your Student Portal ID.`,
  },
  {
    id: 'follow',
    label: 'Gentle Follow-Up',
    build: (l: Lead) =>
      `Namaste ${l.name}, checking in about your ${l.level} learning roadmap for ${l.batch}. Would you like our counsellor to call today?`,
  },
];

export function AiCrmWhatsappLeadsPage() {
  const [leads, setLeads] = useState<Lead[]>(INITIAL_LEADS);
  const [selectedId, setSelectedId] = useState(INITIAL_LEADS[0].id);
  const [templateId, setTemplateId] = useState(TEMPLATES[0].id);
  const [nextNum, setNextNum] = useState(130);
  const [toast, setToast] = useState('');

  const selectedLead = leads.find((l) => l.id === selectedId) ?? leads[0];
  const activeTemplate = TEMPLATES.find((t) => t.id === templateId) ?? TEMPLATES[0];
  const enrolledCount = 39 + leads.filter((l) => l.stage === 'Enrolled').length;

  function convertLead(lead: Lead) {
    if (lead.stage === 'Enrolled') return;
    const stuId = `WA-STU_${nextNum}`;
    setNextNum((n) => n + 1);
    setLeads((prev) =>
      prev.map((l) => (l.id === lead.id ? { ...l, stage: 'Enrolled' } : l))
    );
    setToast(`${lead.name} converted to active Student ID ${stuId} in ${lead.batch}.`);
  }

  return (
    <>
      <section className="bg-sys-surface-alt border-b border-sys-outline-variant py-section-md">
        <div className="max-w-7xl mx-auto px-page-margin grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
          <div className="lg:col-span-6 flex flex-col gap-gutter-md items-start">
            <Badge variant="surface">AI CRM &amp; WHATSAPP LEADS</Badge>
            <h1 className="font-headline text-headline-lg-mobile md:text-display-lg text-sys-on-surface text-balance">
              Never miss a single admission enquiry.
            </h1>
            <p className="font-body text-body-lg text-sys-on-surface-variant text-pretty">
              Turn every walk-in and free CEFR level test taker into an enrolled student with structured counsellor pipelines, 1-tap WhatsApp follow-ups, and instant student ID conversion.
            </p>
            <ul className="flex flex-col gap-2">
              {[
                'Auto-capture leads from white-labeled CEFR A1–C1 level tests',
                '1-tap WhatsApp templates for demo invites & fee reminders',
                'Instant 1-click conversion into active student IDs (WA-STU_101)',
              ].map((b) => (
                <li key={b} className="flex items-center gap-2 font-body text-body-md text-sys-on-surface">
                  <CheckCircle2 className="w-5 h-5 text-sys-module-crm shrink-0" aria-hidden="true" />
                  {b}
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-6">
            <div className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-xs shadow-ambient">
              <img
                src="/marketing/images/room_counsellor_portal.jpg"
                alt="Counsellor Portal & WhatsApp CRM preview"
                decoding="async"
                className="w-full rounded-xl object-cover aspect-[4/3] block"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Interactive WhatsApp CRM Sandbox */}
      <section id="crm-sandbox" className="bg-sys-surface py-section-md">
        <div className="max-w-7xl mx-auto px-page-margin flex flex-col gap-gutter-xl">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
            <div className="max-w-2xl flex flex-col gap-gutter-xs">
              <Badge variant="primary">INTERACTIVE CRM SANDBOX</Badge>
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-sys-on-surface">
                Counsellor Pipeline &amp; WhatsApp Desk
              </h2>
              <p className="font-body text-body-md text-sys-on-surface-variant">
                Click any prospect to load a personalized WhatsApp message, or convert a fee-ready lead into an active student ID.
              </p>
            </div>

            <div className="bg-sys-surface-alt border border-sys-outline-variant rounded-xl px-4 py-2.5 flex items-center gap-2 self-start">
              <Users className="w-4 h-4 text-sys-module-crm" aria-hidden="true" />
              <span className="font-label text-label-md text-sys-on-surface tabular-nums">
                Enrolled This Month: {enrolledCount}
              </span>
            </div>
          </div>

          {toast && (
            <div
              role="status"
              className="bg-sys-success/10 border border-sys-success/30 text-sys-on-surface rounded-xl px-4 py-3 flex items-center justify-between gap-4 font-body text-body-sm"
            >
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-sys-success shrink-0" aria-hidden="true" />
                {toast}
              </span>
              <button
                type="button"
                onClick={() => setToast('')}
                className="font-label text-label-sm text-sys-primary"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
            {/* Pipeline */}
            <div className="lg:col-span-7 bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <div>
                <h3 className="font-headline text-headline-sm text-sys-on-surface">
                  Active Enquiry Pipeline
                </h3>
                <p className="font-body text-body-sm text-sys-on-surface-variant">
                  Click WhatsApp to pre-fill a message, or Convert to issue a Student ID
                </p>
              </div>
              <div className="flex flex-col gap-gutter-sm">
                {leads.map((lead) => {
                  const isSel = lead.id === selectedLead.id;
                  const enrolled = lead.stage === 'Enrolled';
                  return (
                    <div
                      key={lead.id}
                      className={`rounded-xl border p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm transition-colors ${
                        isSel
                          ? 'border-sys-primary bg-sys-primary-container/20'
                          : 'border-sys-outline-variant bg-sys-surface-alt/50'
                      }`}
                    >
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-title text-title-md text-sys-on-surface">
                            {lead.name}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full font-label text-label-sm ${
                              enrolled
                                ? 'bg-sys-success/15 text-sys-success'
                                : 'bg-sys-surface-card border border-sys-outline-variant text-sys-on-surface-variant'
                            }`}
                          >
                            {lead.stage}
                          </span>
                        </div>
                        <span className="font-body text-body-sm text-sys-on-surface-variant">
                          {lead.level} · {lead.batch}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setSelectedId(lead.id)}
                          className="px-3 py-2 min-h-[44px] rounded-lg bg-sys-surface-card border border-sys-outline-variant text-sys-on-surface hover:border-sys-module-crm font-label text-label-sm transition-colors"
                        >
                          WhatsApp
                        </button>
                        <button
                          type="button"
                          disabled={enrolled}
                          onClick={() => convertLead(lead)}
                          className={`px-3 py-2 min-h-[44px] rounded-lg font-label text-label-sm transition-colors ${
                            enrolled
                              ? 'bg-sys-success/15 text-sys-success cursor-default'
                              : 'bg-sys-primary text-sys-on-primary hover:bg-sys-primary-hover'
                          }`}
                        >
                          {enrolled ? 'Enrolled ✓' : 'Convert'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Composer */}
            <div className="lg:col-span-5 bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-headline text-headline-sm text-sys-on-surface">
                  1-Tap WhatsApp Composer
                </h3>
                <span className="px-2.5 py-1 rounded-full bg-sys-module-crm/15 text-sys-module-crm font-label text-label-sm">
                  {selectedLead.name}
                </span>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="wa-template-select"
                  className="font-label text-label-md text-sys-on-surface"
                >
                  Choose Template
                </label>
                <select
                  id="wa-template-select"
                  value={templateId}
                  onChange={(e) => setTemplateId(e.target.value)}
                  className="min-h-[44px] px-3 rounded-lg bg-sys-surface border border-sys-outline-variant text-sys-on-surface font-body text-body-sm"
                >
                  {TEMPLATES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="bg-sys-surface-alt border border-sys-outline-variant rounded-xl p-gutter-md font-body text-body-md text-sys-on-surface min-h-[120px]">
                {activeTemplate.build(selectedLead)}
              </div>

              <button
                type="button"
                onClick={() =>
                  setToast(`WhatsApp "${activeTemplate.label}" ready to send to ${selectedLead.name}.`)
                }
                className="w-full min-h-[44px] rounded-lg bg-sys-module-crm text-sys-on-primary hover:opacity-90 transition-opacity font-label text-label-lg inline-flex items-center justify-center gap-2"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                Send via WhatsApp
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-sys-surface-alt border-t border-sys-outline-variant py-section-md">
        <div className="max-w-7xl mx-auto px-page-margin grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter-lg">
          {[
            {
              icon: HelpCircle,
              title: 'Free CEFR Level Test',
              desc: 'Share your white-labeled A1–C1 test link on Instagram, Google, or WhatsApp to capture scores & phones automatically.',
            },
            {
              icon: Users,
              title: 'Structured Pipeline',
              desc: 'Move prospects cleanly from New Enquiry to Demo Booked, Fee Pending, and Enrolled with follow-up timestamps.',
            },
            {
              icon: MessageSquare,
              title: 'Pre-Filled Templates',
              desc: "Send batch schedules, demo links, and direct UPI QR fee instructions in one tap with the prospect's name filled.",
            },
            {
              icon: UserPlus,
              title: '1-Click Onboarding',
              desc: 'Convert any paid enquiry into an active student ID (WA-STU_101) in one click and unlock their portal.',
            },
          ].map((c) => (
            <div
              key={c.title}
              className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-lg flex flex-col gap-gutter-sm shadow-sm"
            >
              <div className="w-10 h-10 rounded-lg bg-sys-module-crm/10 text-sys-module-crm flex items-center justify-center">
                <c.icon className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="font-headline text-headline-sm text-sys-on-surface">
                {c.title}
              </h3>
              <p className="font-body text-body-sm text-sys-on-surface-variant">
                {c.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      <FinalCtaBanner
        title="Turn more enquiries into enrolled students this month."
        subtitle="See how coaching institutes use our Free CEFR Test and WhatsApp CRM to double demo-to-admission conversions."
      />
    </>
  );
}
