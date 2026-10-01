import { useState, FormEvent, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GraduationCap } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/hooks/useAuth';
import { Button, Input, Card, LoadingSpinner } from '@/components/ui';
import { APP_NAME } from '@/lib/constants';

export default function LoginPage() {
  const navigate = useNavigate();
  const { signIn, user, loading: authLoading } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      navigate('/dashboard', { replace: true });
    }
  }, [user, navigate]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!email.trim()) {
      toast.error('Please enter your email address.');
      return;
    }

    if (!password) {
      toast.error('Please enter your password.');
      return;
    }

    setIsSubmitting(true);

    const { error } = await signIn(email.trim(), password);
    setIsSubmitting(false);

    if (error) {
      if (error.toLowerCase().includes('invalid login')) {
        toast.error('Incorrect email or password. Please try again.');
      } else if (error.toLowerCase().includes('too many')) {
        toast.error('Too many login attempts. Please wait a moment and try again.');
      } else {
        toast.error('Unable to sign in. Please try again.');
      }
      return;
    }

    toast.success('Welcome back!');
  };

  if (authLoading) {
    return (
      <div className="flex justify-center">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <>
      {/* Branding */}
      <div className="text-center">
        <div className="flex justify-center">
          <div className="rounded-full bg-teal-600 p-3">
            <GraduationCap className="h-8 w-8 text-white" />
          </div>
        </div>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-gray-900">
          {APP_NAME}
        </h1>
        <p className="mt-1 text-sm text-gray-500">School Management Platform</p>
      </div>

      {/* Login Card */}
      <Card className="mt-8 p-8 shadow-sm">
        <h2 className="text-center text-xl font-semibold text-gray-900">
          Sign in to your account
        </h2>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700">
              Email address
            </label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@school.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1"
              required
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-sm font-medium text-gray-700"
            >
              Password
            </label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1"
              required
            />
          </div>

          <div className="flex items-center justify-end">
            <Link
              to="/auth/forgot-password"
              className="text-sm font-medium text-teal-600 hover:text-teal-500"
            >
              Forgot your password?
            </Link>
          </div>

          <Button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-teal-600 hover:bg-teal-700 text-white"
          >
            {isSubmitting ? <LoadingSpinner /> : 'Sign in'}
          </Button>
        </form>
      </Card>

      {/* Sign-up link */}
      <p className="text-center text-sm text-gray-500">
        Don&apos;t have an account?{' '}
        <Link
          to="/auth/signup"
          className="font-medium text-teal-600 hover:text-teal-500"
        >
          Create one now
        </Link>
      </p>
    </>
  );
}
