'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
import { Badge } from '@/components/marketing/ui/Badge';

export function DemoPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [institute, setInstitute] = useState('');
  const [size, setSize] = useState('100–300 students');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    const phoneDigits = phone.replace(/\D/g, '');
    if (phoneDigits.length < 10 || phoneDigits.length > 15) {
      setErrorMsg('Please enter a valid 10-digit WhatsApp or phone number.');
      return;
    }
    setSubmitting(true);
    try {
      const coachingName = institute.trim() || `${name.trim()} Academy`;
      const res = await fetch('/api/public/saas-leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerName: name.trim(),
          coachingName,
          phone: phone.trim(),
          email: email.trim() || undefined,
          studentSizeLabel: size,
          notes: `Requested personalised demo on /demo for ${coachingName} (${size})`,
          website: '',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data?.error || 'Could not submit your request right now. Please try again.');
        return;
      }
      setSubmitted(true);
    } catch {
      setErrorMsg('Network error. Please check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="bg-sys-surface-alt py-section-md">
      <div className="max-w-7xl mx-auto px-page-margin grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        {/* Left info column */}
        <div className="lg:col-span-5 flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-gutter-md items-start">
            <Badge variant="surface">REQUEST A DEMO</Badge>
            <h1 className="font-headline text-headline-lg-mobile md:text-display-lg text-sys-on-surface text-balance">
              Less admin chaos. See how.
            </h1>
            <p className="font-body text-body-lg text-sys-on-surface-variant text-pretty">
              See how Shine Your Skill brings your students, teachers, fees, and admissions into one branded portal.
            </p>
          </div>

          <ul className="flex flex-col gap-gutter-sm">
            {[
              'A walkthrough of Shine Your Skill and its 7 modules',
              'Custom white-label & 0% UPI setup guidance',
              'Module guidance based on your institute size',
            ].map((item) => (
              <li key={item} className="flex items-start gap-gutter-sm">
                <CheckCircle2
                  className="w-5 h-5 text-sys-primary shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span className="font-body text-body-md text-sys-on-surface">
                  {item}
                </span>
              </li>
            ))}
          </ul>

          <div className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-xs shadow-sm">
            <img
              src="/marketing/images/room_counsellor_portal.jpg"
              alt="Shine Your Skill Counsellor & Demo preview"
              decoding="async"
              className="w-full rounded-xl object-cover aspect-[4/3] block"
            />
          </div>
        </div>

        {/* Right form card */}
        <div className="lg:col-span-7">
          <div className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-xl shadow-ambient flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-1">
              <h2 className="font-headline text-headline-md text-sys-on-surface">
                Get a personalised Shine Your Skill demo
              </h2>
              <p className="font-body text-body-md text-sys-on-surface-variant">
                A walkthrough built around your batches, teachers, and fee workflows.
              </p>
            </div>

            {submitted ? (
              <div
                id="demo-success"
                role="status"
                className="bg-sys-success/10 border border-sys-success/30 rounded-xl p-gutter-lg flex flex-col gap-gutter-sm"
              >
                <div className="flex items-center gap-2 text-sys-success font-headline text-title-lg">
                  <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
                  <span>Demo request received</span>
                </div>
                <p className="font-body text-body-md text-sys-on-surface">
                  Thanks{name ? `, ${name}` : ''}! Our onboarding team will reach out to{' '}
                  <strong>{email || 'your email'}</strong> within 2 business hours with your live white-label preview link.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="self-start font-label text-label-md text-sys-primary hover:text-sys-primary-hover mt-2"
                >
                  Submit another request →
                </button>
              </div>
            ) : (
              <form
                id="demo-form"
                onSubmit={handleSubmit}
                className="flex flex-col gap-gutter-md"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="demo-name"
                      className="font-label text-label-md text-sys-on-surface"
                    >
                      Full Name *
                    </label>
                    <input
                      id="demo-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Rajeshwari Kulkarni"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-sys-surface border border-sys-outline-variant text-sys-on-surface font-body text-body-md focus:border-sys-primary focus:ring-1 focus:ring-sys-primary"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="demo-email"
                      className="font-label text-label-md text-sys-on-surface"
                    >
                      Official Email *
                    </label>
                    <input
                      id="demo-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="owner@youracademy.com"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-sys-surface border border-sys-outline-variant text-sys-on-surface font-body text-body-md focus:border-sys-primary focus:ring-1 focus:ring-sys-primary"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="demo-phone"
                      className="font-label text-label-md text-sys-on-surface"
                    >
                      WhatsApp / Phone Number *
                    </label>
                    <input
                      id="demo-phone"
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98XXX XXXXX"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-sys-surface border border-sys-outline-variant text-sys-on-surface font-body text-body-md focus:border-sys-primary focus:ring-1 focus:ring-sys-primary"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="demo-institute"
                      className="font-label text-label-md text-sys-on-surface"
                    >
                      Institute Name *
                    </label>
                    <input
                      id="demo-institute"
                      type="text"
                      required
                      value={institute}
                      onChange={(e) => setInstitute(e.target.value)}
                      placeholder="e.g. Fuzion Academy"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-sys-surface border border-sys-outline-variant text-sys-on-surface font-body text-body-md focus:border-sys-primary focus:ring-1 focus:ring-sys-primary"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="demo-size"
                    className="font-label text-label-md text-sys-on-surface"
                  >
                    Active Student Count
                  </label>
                  <select
                    id="demo-size"
                    value={size}
                    onChange={(e) => setSize(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-sys-surface border border-sys-outline-variant text-sys-on-surface font-body text-body-md focus:border-sys-primary focus:ring-1 focus:ring-sys-primary"
                  >
                    <option>Under 100 students</option>
                    <option>100–300 students</option>
                    <option>300–500 students</option>
                    <option>500+ / Multi-Branch</option>
                  </select>
                </div>

                {errorMsg && (
                  <p role="alert" className="rounded-lg bg-sys-error/10 border border-sys-error/30 px-3.5 py-2.5 font-body text-body-sm text-sys-error">
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[48px] mt-gutter-xs rounded-lg bg-sys-primary text-sys-on-primary hover:bg-sys-primary-hover transition-colors font-label text-label-lg disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {submitting ? 'Submitting...' : 'Book My Personalised Demo →'}
                </button>

                <div className="flex flex-col gap-1 font-body text-body-sm text-sys-on-surface-variant">
                  <p>
                    * Required fields. Please use your official institute email address.
                  </p>
                  <p>
                    Your details will be used to respond to this enquiry. Read our{' '}
                    <Link
                      href="/privacy-policy"
                      className="text-sys-primary hover:underline"
                    >
                      Privacy Policy
                    </Link>
                    .
                  </p>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
