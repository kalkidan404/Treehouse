import { BrandLogo } from '../../components/common/BrandLogo';
import { RegisterForm } from './RegisterForm';

export default function RegisterPage() {
  return (
    <main id="main-content" className="min-h-screen flex items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center gap-6 mb-8">
          <BrandLogo />
          <div className="text-center">
            <h1 className="font-serif text-2xl text-[var(--text-main)]">Join the library</h1>
            <p className="text-sm text-[var(--text-muted)] mt-1">
              Share the books on your shelf. Discover your next read.
            </p>
          </div>
        </div>
        <div className="card p-6">
          <RegisterForm />
        </div>
      </div>
    </main>
  );
}
