import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardSection, Button, Input } from '../components/ui';
import { authLogin } from '../lib/bridge';

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await authLogin({ email, password });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center" style={{ background: 'var(--kts-bg-secondary)' }}>
      <Card className="w-full max-w-md p-8">
        <CardSection title="Sign in" subtitle="Welcome back to KTS Master Control">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex flex-col gap-1">
              <label className="block text-[var(--kts-font-size-xs)] font-medium text-[var(--kts-text-secondary)] uppercase tracking-[0.08em]">
                Email address
              </label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.currentTarget.value)}
                placeholder="you@karstechsolutions.com"
                className="w-full"
                required
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="block text-[var(--kts-font-size-xs)] font-medium text-[var(--kts-text-secondary)] uppercase tracking-[0.08em]">
                Password
              </label>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.currentTarget.value)}
                placeholder="••••••••"
                className="w-full"
                required
              />
            </div>
            {error && (
              <div className="p-3 rounded-[var(--kts-radius-base)] bg-[var(--kts-status-error-bg)] border border-[var(--kts-status-error)] text-[var(--kts-status-error)] text-xs">
                {error}
              </div>
            )}
            <Button
              type="submit"
              variant="primary"
              size="base"
              loading={loading}
              disabled={loading || !email || !password}
              className="w-full"
            >
              Sign in
            </Button>
          </form>
          <p className="mt-4 text-center text-[var(--kts-text-secondary)] text-[var(--kts-font-size-xs)]">
            Don't have an account? <a href="#" className="text-[var(--kts-brand-primary)] hover:text-[var(--kts-brand-secondary)] font-medium">Contact your administrator</a>
          </p>
        </CardSection>
      </Card>
    </div>
  );
}
