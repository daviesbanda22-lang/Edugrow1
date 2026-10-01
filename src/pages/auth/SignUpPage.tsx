import { useState, FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GraduationCap } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/hooks/useAuth';
import { Button, Input, Card, LoadingSpinner } from '@/components/ui';
import { APP_NAME } from '@/lib/constants';

const MIN_PASSWORD_LENGTH = 8;

export default function SignUpPage() {
  const navigate = useNavigate();
  const { signUp } = useAuth();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const validate = (): string | null => {
    if (!firstName.trim()) return 'First name is required.';
    if (!lastName.trim()) return 'Last name is required.';
    if (!email.trim()) return 'Email address is required.';
    if (password.length < MIN_PASSWORD_LENGTH)
      return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
    if (password !== confirmPassword) return 'Passwords do not match.';
    return null;
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const validationError = validate();
    if (validationError) {
      toast.error(validationError);
      return;
    }

    setIsSubmitting(true);

    const { error } = await signUp(email.trim(), password, firstName.trim(), lastName.trim());
    setIsSubmitting(false);

    if (error) {
      if (error.toLowerCase().includes('already registered')) {
        toast.error('An account with this email already exists. Please sign in.');
      } else {
        toast.error('Unable to create account. Please try again.');
      }
      return;
    }

    setIsSuccess(true);
    toast.success('Account created successfully!');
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
              We&apos;ve sent a confirmation link to{' '}
              <span className="font-medium text-gray-900">{email}</span>. Please
              verify your email to get started.
            </p>
            <Button
              onClick={() => navigate('/auth/login')}
              className="w-full bg-teal-600 hover:bg-teal-700 text-white"
            >
              Back to sign in
            </Button>
          </div>
        ) : (
          /* ---- Sign-up form ---- */
          <>
            <h2 className="text-center text-xl font-semibold text-gray-900">
              Create your account
            </h2>

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="firstName"
                    className="block text-sm font-medium text-gray-700"
                  >
                    First name
                  </label>
                  <Input
                    id="firstName"
                    type="text"
                    autoComplete="given-name"
                    placeholder="Jane"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="mt-1"
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="lastName"
                    className="block text-sm font-medium text-gray-700"
                  >
                    Last name
                  </label>
                  <Input
                    id="lastName"
                    type="text"
                    autoComplete="family-name"
                    placeholder="Doe"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="mt-1"
                    required
                  />
                </div>
              </div>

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
                  autoComplete="new-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1"
                  required
                />
                <p className="mt-1 text-xs text-gray-400">
                  Minimum {MIN_PASSWORD_LENGTH} characters
                </p>
              </div>

              <div>
                <label
                  htmlFor="confirmPassword"
                  className="block text-sm font-medium text-gray-700"
                >
                  Confirm password
                </label>
                <Input
                  id="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  placeholder="••••••••"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1"
                  required
                />
                {confirmPassword.length > 0 && password !== confirmPassword && (
                  <p className="mt-1 text-xs text-red-500">
                    Passwords do not match.
                  </p>
                )}
              </div>

              <Button
                type="submit"
                disabled={isSubmitting}
                className="w-full bg-teal-600 hover:bg-teal-700 text-white"
              >
                {isSubmitting ? <LoadingSpinner /> : 'Create account'}
              </Button>
            </form>
          </>
        )}
      </Card>

      {/* Login link */}
      {!isSuccess && (
        <p className="text-center text-sm text-gray-500">
          Already have an account?{' '}
          <Link
            to="/auth/login"
            className="font-medium text-teal-600 hover:text-teal-500"
          >
            Sign in
          </Link>
        </p>
      )}
    </>
  );
}
