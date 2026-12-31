'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronDown, Menu, X } from 'lucide-react';
import {
  PRIMARY_NAV_LINKS,
  PRODUCT_DROPDOWN_LEFT,
  PRODUCT_DROPDOWN_RIGHT,
} from '@/data/marketing/navigation';
import { BrandLogo } from '@/components/marketing/ui/BrandLogo';
import { NavIcon } from '@/components/marketing/ui/NavIcon';

export function Navbar() {
  const [productsOpen, setProductsOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    setProductsOpen(false);
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setProductsOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setProductsOpen(false);
        setMobileOpen(false);
      }
    }
    document.addEventListener('click', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('click', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const isProductRoute = [
    '/products',
    '/white-label',
    '/admin-profit-tracker',
    '/ai-crm-whatsapp-leads',
    '/games',
    '/security',
  ].includes(pathname);

  return (
    <header className="sticky top-0 z-40 bg-sys-surface border-b border-sys-outline-variant">
      <div className="max-w-7xl mx-auto px-page-margin h-[72px] flex items-center justify-between gap-gutter-sm md:gap-gutter-lg">
        <BrandLogo variant="light" />

        <nav aria-label="Primary" className="hidden lg:flex items-center gap-4 lg:gap-gutter-xl">
          <div className="relative" ref={wrapperRef}>
            <button
              type="button"
              aria-expanded={productsOpen}
              aria-controls="products-dropdown"
              onClick={() => setProductsOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1 font-label text-label-md transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sys-primary rounded px-1 py-1 min-h-[44px] ${
                isProductRoute || productsOpen
                  ? 'text-sys-primary'
                  : 'text-sys-on-surface hover:text-sys-primary'
              }`}
            >
              <span>Products</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-state-change ${
                  productsOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {productsOpen && (
              <div
                id="products-dropdown"
                className="animate-dropdown-in absolute left-0 top-full mt-2 w-[640px] max-w-[calc(100vw-2rem)] bg-sys-surface-card border border-sys-outline-variant rounded-xl shadow-lg p-gutter-lg z-50"
              >
                <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-lg">
                  <div className="md:col-span-5 flex flex-col gap-gutter-sm">
                    <span className="font-label text-label-sm text-sys-primary">
                      PRODUCTS &amp; PORTALS
                    </span>
                    <div className="flex flex-col gap-1">
                      {PRODUCT_DROPDOWN_LEFT.map((item) => (
                        <Link
                          key={item.to}
                          href={item.to}
                          onClick={() => setProductsOpen(false)}
                          className="flex items-start gap-gutter-sm p-2 rounded-lg hover:bg-sys-surface-alt transition-colors duration-state-change"
                        >
                          <NavIcon
                            name={item.icon}
                            className={`w-5 h-5 shrink-0 mt-0.5 ${item.colorClass}`}
                          />
                          <div className="flex flex-col">
                            <span className="font-label text-label-md text-sys-on-surface">
                              {item.label}
                            </span>
                            <span className="font-body text-body-sm text-sys-on-surface-variant">
                              {item.description}
                            </span>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>

                  <div className="md:col-span-7 flex flex-col gap-gutter-sm md:border-l md:border-sys-outline-variant md:pl-gutter-lg">
                    <span className="font-label text-label-sm text-sys-primary">
                      KEY FEATURES
                    </span>
                    <div className="grid grid-cols-1 gap-1">
                      {PRODUCT_DROPDOWN_RIGHT.map((item) => (
                        <Link
                          key={item.label}
                          href={item.to}
                          onClick={() => setProductsOpen(false)}
                          className="flex items-start gap-gutter-sm p-2 rounded-lg hover:bg-sys-surface-alt transition-colors duration-state-change"
                        >
                          <NavIcon
                            name={item.icon}
                            className={`w-5 h-5 shrink-0 mt-0.5 ${item.colorClass}`}
                          />
                          <div className="flex flex-col">
                            <span className="font-label text-label-md text-sys-on-surface">
                              {item.label}
                            </span>
                            <span className="font-body text-body-sm text-sys-on-surface-variant">
                              {item.description}
                            </span>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mt-gutter-md pt-gutter-sm border-t border-sys-outline-variant flex items-center justify-between">
                  <span className="font-body text-body-sm text-sys-on-surface-variant">
                    All 7 modules included in one plan
                  </span>
                  <Link
                    href="/products"
                    onClick={() => setProductsOpen(false)}
                    className="font-label text-label-md text-sys-primary hover:text-sys-primary-hover transition-colors duration-state-change"
                  >
                    Explore all features →
                  </Link>
                </div>
              </div>
            )}
          </div>

          {PRIMARY_NAV_LINKS.map((link) => (
            <Link key={link.to} href={link.to} className={(() => { const isActive = pathname === link.to; return `font-label text-label-md transition-colors duration-state-change whitespace-nowrap py-2 ${
                  isActive
                    ? 'text-sys-primary'
                    : 'text-sys-on-surface-variant hover:text-sys-primary'
                }`; })()}>
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-gutter-xs sm:gap-gutter-md shrink-0">
          <Link
            href="/auth"
            className="hidden sm:inline-flex items-center justify-center px-3 py-2 min-h-[44px] rounded-lg border border-sys-outline-variant bg-sys-surface-card text-sys-on-surface hover:bg-sys-surface-alt hover:border-sys-primary/40 transition-colors duration-state-change font-label text-label-md whitespace-nowrap"
          >
            Portal Login
          </Link>
          <Link
            href="/demo"
            className="inline-flex items-center justify-center gap-gutter-sm px-3 sm:px-gutter-lg py-2 sm:py-2.5 min-h-[44px] rounded-lg bg-sys-primary text-sys-on-primary hover:bg-sys-primary-hover active:scale-[0.98] transition-[color,background-color,border-color,transform] duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sys-primary whitespace-nowrap font-label text-label-md sm:text-label-lg"
          >
            <span className="sm:hidden">Demo</span>
            <span className="hidden sm:inline">Request a demo</span>
          </Link>
          <button
            type="button"
            aria-expanded={mobileOpen}
            aria-controls="mobile-menu-drawer"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="lg:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-sys-outline-variant bg-sys-surface-card text-sys-on-surface hover:bg-sys-surface-alt transition-colors duration-state-change shrink-0"
          >
            {mobileOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div
          id="mobile-menu-drawer"
          className="animate-dropdown-in lg:hidden border-t border-sys-outline-variant bg-sys-surface-card px-page-margin py-gutter-md flex flex-col gap-gutter-sm shadow-lg max-h-[calc(100vh-72px)] overflow-y-auto"
        >
          <span className="font-label text-label-sm text-sys-primary">
            PRODUCTS &amp; PORTALS
          </span>
          <div className="grid grid-cols-1 gap-1">
            {PRODUCT_DROPDOWN_LEFT.map((item) => (
              <Link
                key={item.to}
                href={item.to}
                className="flex items-center gap-gutter-sm px-2 py-2.5 min-h-[44px] rounded-lg hover:bg-sys-surface-alt font-label text-label-md text-sys-on-surface"
              >
                <NavIcon name={item.icon} className={`w-5 h-5 ${item.colorClass}`} />
                <span>{item.label}</span>
              </Link>
            ))}
          </div>
          <div className="border-t border-sys-outline-variant pt-gutter-sm flex flex-col gap-1">
            {[...PRIMARY_NAV_LINKS, { to: '/resources', label: 'Resources' }, { to: '/contact', label: 'Contact Us' }, { to: '/level-test', label: 'Free Level Test' }, { to: '/auth', label: 'Portal Login' }].map(
              (link) => (
                <Link key={link.to} href={link.to} className={(() => { const isActive = pathname === link.to; return `px-2 py-2.5 min-h-[44px] flex items-center rounded-lg hover:bg-sys-surface-alt font-label text-label-md ${
                      isActive ? 'text-sys-primary bg-sys-primary-container/50' : 'text-sys-on-surface'
                    }`; })()}>
                  {link.label}
                </Link>
              )
            )}
          </div>
        </div>
      )}
    </header>
  );
}
