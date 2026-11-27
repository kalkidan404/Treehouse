import { useState } from 'react';
import { Dialog } from '../ui/Dialog';
import { LoginForm } from '../../pages/auth/LoginForm';
import { RegisterForm } from '../../pages/auth/RegisterForm';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  /** Which form to show initially */
  initialTab?: 'login' | 'register';
}

export function AuthModal({ open, onClose, initialTab = 'login' }: AuthModalProps) {
  const [tab, setTab] = useState<'login' | 'register'>(initialTab);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={tab === 'login' ? 'Log in to Treehouse' : 'Join the library'}
      size="max-w-md"
    >
      {/* Tab switcher */}
      <div className="flex gap-1 mb-6 p-1 bg-[var(--surface)] rounded-lg">
        <button
          onClick={() => setTab('login')}
          className={`flex-1 py-1.5 text-sm font-medium rounded transition-colors ${
            tab === 'login'
              ? 'bg-[var(--surface-elevated)] text-[var(--text-main)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
          }`}
        >
          Log in
        </button>
        <button
          onClick={() => setTab('register')}
          className={`flex-1 py-1.5 text-sm font-medium rounded transition-colors ${
            tab === 'register'
              ? 'bg-[var(--surface-elevated)] text-[var(--text-main)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
          }`}
        >
          Register
        </button>
      </div>

      {tab === 'login' ? (
        <LoginForm onSuccess={onClose} isModal />
      ) : (
        <RegisterForm onSuccess={onClose} isModal />
      )}
    </Dialog>
  );
}
