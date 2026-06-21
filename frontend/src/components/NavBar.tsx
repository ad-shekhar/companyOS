'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useEffect } from 'react';
import { ShieldCheck, LayoutDashboard, Cpu, Menu, X, Brain, BarChart2 } from 'lucide-react';
import { fetchSystemStatus } from '../utils/api';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8001';

export default function NavBar() {
  const pathname = usePathname();
  const [isOnline, setIsOnline] = useState<boolean | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [brainDocs, setBrainDocs] = useState<number | null>(null);

  useEffect(() => {
    const check = async () => {
      try {
        const res = await fetch(`${BASE_URL}/health`, { cache: 'no-store' });
        setIsOnline(res.ok);
      } catch {
        setIsOnline(false);
      }
    };
    check();
    const t = setInterval(check, 8000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const fetchBrain = async () => {
      try {
        const status = await fetchSystemStatus();
        setBrainDocs(status.brain_stats?.total_documents ?? 0);
      } catch {
        // non-critical
      }
    };
    fetchBrain();
    const t = setInterval(fetchBrain, 15000);
    return () => clearInterval(t);
  }, []);

  const links = [
    { href: '/dashboard',     label: 'Dashboard',    icon: LayoutDashboard },
    { href: '/brain',         label: 'Brain',        icon: Brain },
    { href: '/analytics',     label: 'Analytics',    icon: BarChart2 },
    { href: '/agents',        label: 'AI Agents',    icon: Cpu },
    { href: '/integrations',  label: 'Integrations', icon: ShieldCheck },
  ];

  return (
    <nav
      className="sticky top-0 z-50 w-full"
      style={{
        background: 'rgba(9,9,11,0.9)',
        backdropFilter: 'blur(24px)',
        borderBottom: '1px solid rgba(255,255,255,0.07)',
      }}
    >
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2.5 group flex-shrink-0">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center font-black text-white text-sm"
            style={{ background: 'linear-gradient(135deg, #3B82F6 0%, #8B5CF6 100%)' }}
          >
            Ω
          </div>
          <span
            className="font-bold text-[17px] tracking-tight"
            style={{ fontFamily: 'var(--font-display)', color: 'var(--text)' }}
          >
            CompanyOS
          </span>
        </Link>

        {/* Desktop nav */}
        <div className="hidden lg:flex items-center gap-0.5">
          {links.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || (href !== '/' && pathname?.startsWith(href));
            const isBrain = href === '/brain';
            return (
              <Link
                key={href}
                href={href}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all relative"
                style={{
                  color: active ? 'var(--text)' : 'var(--text-2)',
                  background: active ? 'rgba(255,255,255,0.07)' : 'transparent',
                }}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
                {isBrain && brainDocs !== null && brainDocs > 0 && (
                  <span
                    className="ml-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold"
                    style={{ background: 'rgba(139,92,246,0.2)', color: '#C4B5FD', lineHeight: 1.2 }}
                  >
                    {brainDocs}
                  </span>
                )}
              </Link>
            );
          })}
        </div>

        {/* Right side */}
        <div className="flex items-center gap-3">
          {/* Connection status */}
          <div
            className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium"
            style={{
              background: isOnline ? 'var(--green-dim)' : isOnline === false ? 'var(--red-dim)' : 'rgba(255,255,255,0.04)',
              border: `1px solid ${isOnline ? 'rgba(34,197,94,0.25)' : isOnline === false ? 'rgba(239,68,68,0.25)' : 'var(--border)'}`,
              color: isOnline ? '#86EFAC' : isOnline === false ? '#FCA5A5' : 'var(--text-2)',
            }}
          >
            {isOnline ? (
              <><span className="dot dot-green" /><span>AI Online</span></>
            ) : isOnline === false ? (
              <><span className="dot dot-red" /><span>Offline</span></>
            ) : (
              <><span className="dot dot-zinc" /><span>Connecting…</span></>
            )}
          </div>

          {/* Mobile menu toggle */}
          <button
            className="lg:hidden btn btn-ghost btn-sm"
            onClick={() => setMenuOpen(v => !v)}
            aria-label="Toggle menu"
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div
          className="lg:hidden px-6 py-4 flex flex-col gap-2"
          style={{ borderTop: '1px solid var(--border)' }}
        >
          {links.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium"
              style={{ color: 'var(--text-2)', background: 'rgba(255,255,255,0.03)' }}
            >
              <Icon className="w-4 h-4" />
              {label}
            </Link>
          ))}
        </div>
      )}
    </nav>
  );
}
