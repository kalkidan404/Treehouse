import { BrandLogo } from '../../components/common/BrandLogo';
import { LoginForm } from './LoginForm';

export default function LoginPage() {
  return (
    <main id="main-content" className="min-h-screen flex items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center gap-6 mb-8">
          <BrandLogo />
          <h1 className="font-serif text-2xl text-[var(--text-main)]">Welcome back</h1>
        </div>
        <div className="card p-6">
          <LoginForm />
        </div>
      </div>
    </main>
  );
}
