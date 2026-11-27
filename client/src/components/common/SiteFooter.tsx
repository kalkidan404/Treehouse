import { Link } from 'react-router-dom';
import { BrandLogo } from './BrandLogo';
import { ROUTES } from '../../constants';

export function SiteFooter() {
  return (
    <footer className="border-t border-[var(--border)] bg-[var(--surface)] mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-8">

          {/* Brand + tagline */}
          <div className="flex flex-col gap-3 max-w-xs">
            <BrandLogo />
            <p className="text-sm text-[var(--text-muted)] leading-relaxed italic">
              "Books have more than one life. Pass them on."
            </p>
          </div>

          {/* Nav links */}
          <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-8 gap-y-3">
            <FooterLink to={ROUTES.EXPLORE}>Explore</FooterLink>
            <FooterLink to={ROUTES.COMMUNITY}>Community</FooterLink>
            <FooterLink to={ROUTES.CLUBS}>Book Clubs</FooterLink>
          </nav>
        </div>

        <div className="mt-10 pt-6 border-t border-[var(--border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <p className="text-xs text-[var(--secondary-text)]">
            © {new Date().getFullYear()} Treehouse
          </p>
        </div>
      </div>
    </footer>
  );
}

function FooterLink({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link
      to={to}
      className="text-sm text-[var(--text-muted)] hover:text-[var(--primary)] transition-colors"
    >
      {children}
    </Link>
  );
}
