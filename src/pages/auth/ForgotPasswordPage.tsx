import { useState, FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { GraduationCap, ArrowLeft } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/hooks/useAuth';
import { Button, Input, Card, LoadingSpinner } from '@/components/ui';
import { APP_NAME } from '@/lib/constants';

export default function ForgotPasswordPage() {
  const { resetPassword } = useAuth();

  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!email.trim()) {
      toast.error('Please enter your email address.');
      return;
    }

    setIsSubmitting(true);
    await resetPassword(email.trim());
    setIsSubmitting(false);
    setIsSuccess(true);
  };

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

      <Card className="mt-8 p-8 shadow-sm">
        {isSuccess ? (
          /* ---- Success state ---- */
          <div className="text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-teal-100">
              <GraduationCap className="h-6 w-6 text-teal-600" />
            </div>
            <h2 className="text-xl font-semibold text-gray-900">
              Check your email
            </h2>
            <p className="text-sm text-gray-600">
              If an account exists for{' '}
              <span className="font-medium text-gray-900">{email}</span>, you will
              receive a password reset link shortly.
            </p>
            <Link
              to="/auth/login"
              className="inline-flex items-center gap-1 text-sm font-medium text-teal-600 hover:text-teal-500"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to sign in
            </Link>
          </div>
        ) : (
          /* ---- Reset form ---- */
          <>
            <h2 className="text-center text-xl font-semibold text-gray-900">
              Reset your password
            </h2>
            <p className="mt-2 text-center text-sm text-gray-500">
              Enter the email address associated with your account, and we&apos;ll
              send you a link to reset your password.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              <div>
                <label
                  htmlFor="email"
                  className="block text-sm font-medium text-gray-700"
                >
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

              <Button
                type="submit"
                disabled={isSubmitting}
                className="w-full bg-teal-600 hover:bg-teal-700 text-white"
              >
                {isSubmitting ? <LoadingSpinner /> : 'Send reset link'}
              </Button>
            </form>
          </>
        )}
      </Card>

      {/* Back-to-login link */}
      {!isSuccess && (
        <p className="text-center">
          <Link
            to="/auth/login"
            className="inline-flex items-center gap-1 text-sm font-medium text-teal-600 hover:text-teal-500"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to sign in
          </Link>
        </p>
      )}
    </>
  );
}
