import { Link } from 'react-router-dom';
import { ROUTES } from '../constants';

export default function NotFoundPage() {
  return (
    <main
      id="main-content"
      className="min-h-[60vh] flex flex-col items-center justify-center gap-6 px-6 text-center"
    >
      <div className="space-y-3">
        <p className="font-serif text-6xl text-[var(--primary)] opacity-60">404</p>
        <h1 className="font-serif text-2xl text-[var(--text-main)]">
          This page has been shelved elsewhere.
        </h1>
        <p className="text-sm text-[var(--text-muted)] max-w-sm">
          The page you're looking for doesn't exist, or you don't have permission to see it.
        </p>
      </div>
      <Link
        to={ROUTES.EXPLORE}
        className="btn-primary h-10 px-6 rounded-md inline-flex items-center text-sm"
      >
        Browse books
      </Link>
    </main>
  );
}
