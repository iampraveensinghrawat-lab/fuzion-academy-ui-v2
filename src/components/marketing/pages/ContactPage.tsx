'use client';

import { useState, type FormEvent } from 'react';
import { CheckCircle2, Mail, MapPin, MessageSquare } from 'lucide-react';
import { Badge } from '@/components/marketing/ui/Badge';

export function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('White-Label Onboarding');
  const [message, setMessage] = useState('');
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
      const res = await fetch('/api/public/saas-leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerName: name.trim(),
          coachingName: `${name.trim()} (${subject})`,
          phone: phone.trim(),
          email: email.trim() || undefined,
          notes: `[Contact Page — ${subject}] ${message.trim()}`,
          website: '',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data?.error || 'Could not send message right now. Please email hello@shineyourskill.com.');
        return;
      }
      setSubmitted(true);
    } catch {
      setErrorMsg('Network error. Please email hello@shineyourskill.com directly.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="bg-sys-surface-alt py-section-md">
      <div className="max-w-7xl mx-auto px-page-margin grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        <div className="lg:col-span-5 flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-gutter-md items-start">
            <Badge variant="surface">CONTACT US</Badge>
            <h1 className="font-headline text-headline-lg-mobile md:text-display-lg text-sys-on-surface">
              Big plans? Let&apos;s talk.
            </h1>
            <p className="font-body text-body-lg text-sys-on-surface-variant">
              One dedicated team for your product queries, white-label roadmap, and coaching institute onboarding.
            </p>
          </div>

          <div className="flex flex-col gap-gutter-md">
            {[
              {
                icon: Mail,
                title: 'Email Support',
                value: 'hello@shineyourskill.com',
              },
              {
                icon: MessageSquare,
                title: 'WhatsApp Desk',
                value: 'Mon–Sat · 9:30 AM – 7:30 PM IST',
              },
              {
                icon: MapPin,
                title: 'Flagship Center',
                value: 'Sector-11, Pratap Vihar, Ghaziabad, UP, India',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="bg-sys-surface-card border border-sys-outline-variant rounded-xl p-gutter-md flex items-center gap-gutter-md"
              >
                <div className="w-10 h-10 rounded-lg bg-sys-primary-container text-sys-on-primary-container flex items-center justify-center shrink-0">
                  <item.icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-label text-label-md text-sys-on-surface">{item.title}</p>
                  <p className="font-body text-body-sm text-sys-on-surface-variant">
                    {item.value}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="bg-sys-surface-card border border-sys-outline-variant rounded-2xl p-gutter-xl shadow-ambient flex flex-col gap-gutter-lg">
            <h2 className="font-headline text-headline-md text-sys-on-surface">
              Send us a message
            </h2>

            {submitted ? (
              <div
                id="contact-success"
                role="status"
                className="bg-sys-success/10 border border-sys-success/30 rounded-xl p-gutter-lg flex flex-col gap-2"
              >
                <div className="flex items-center gap-2 text-sys-success font-headline text-title-lg">
                  <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
                  <span>Message sent</span>
                </div>
                <p className="font-body text-body-md text-sys-on-surface">
                  Thank you{name ? `, ${name}` : ''}. Our team has received your enquiry and will respond to{' '}
                  <strong>{email}</strong> shortly.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="self-start font-label text-label-md text-sys-primary mt-2"
                >
                  Send another message →
                </button>
              </div>
            ) : (
              <form
                id="contact-form"
                onSubmit={handleSubmit}
                className="flex flex-col gap-gutter-md"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="contact-name"
                      className="font-label text-label-md text-sys-on-surface"
                    >
                      Your Name *
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Full name"
                      className="min-h-[44px] px-3.5 py-2.5 rounded-lg bg-sys-surface border border-sys-outline-variant text-sys-on-surface font-body text-body-md"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="contact-email"
                      className="font-label text-label-md text-sys-on-surface"
                    >
                      Email Address *
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@academy.com"
                      className="min-h-[44px] px-3.5 py-2.5 rounded-lg bg-sys-surface border border-sys-outline-variant text-sys-on-surface font-body text-body-md"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="contact-phone"
                      className="font-label text-label-md text-sys-on-surface"
                    >
                      WhatsApp / Phone Number *
                    </label>
                    <input
                      id="contact-phone"
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98XXX XXXXX"
                      className="min-h-[44px] px-3.5 py-2.5 rounded-lg bg-sys-surface border border-sys-outline-variant text-sys-on-surface font-body text-body-md"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="contact-subject"
                      className="font-label text-label-md text-sys-on-surface"
                    >
                      Topic
                    </label>
                    <select
                      id="contact-subject"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="min-h-[44px] px-3.5 py-2.5 rounded-lg bg-sys-surface border border-sys-outline-variant text-sys-on-surface font-body text-body-md"
                    >
                      <option>White-Label Onboarding</option>
                      <option>Pricing &amp; Multi-Branch Plan</option>
                      <option>Technical Support</option>
                      <option>Partnership Inquiry</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="contact-message"
                    className="font-label text-label-md text-sys-on-surface"
                  >
                    Message *
                  </label>
                  <textarea
                    id="contact-message"
                    rows={5}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Tell us about your institute, batches, or questions..."
                    className="px-3.5 py-2.5 rounded-lg bg-sys-surface border border-sys-outline-variant text-sys-on-surface font-body text-body-md resize-y"
                  />
                </div>

                {errorMsg && (
                  <p role="alert" className="rounded-lg bg-sys-error/10 border border-sys-error/30 px-3.5 py-2.5 font-body text-body-sm text-sys-error">
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[48px] rounded-lg bg-sys-primary text-sys-on-primary hover:bg-sys-primary-hover transition-colors font-label text-label-lg disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {submitting ? 'Sending...' : 'Send Message →'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
