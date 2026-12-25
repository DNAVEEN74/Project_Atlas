'use client';

import { trackProductEvent } from '@/lib/product-analytics';

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import styles from '../auth.module.css';

export default function RegisterPage() {
  const router = useRouter();
  const { register, user, loading } = useAuth();
  const [step, setStep] = useState<'account' | 'verify'>('account');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const [error, setError] = useState('');
  const [accountErrors, setAccountErrors] = useState({ name: '', email: '', password: '', terms: '' });
  const [busy, setBusy] = useState(false);
  const [countdown, setCountdown] = useState(0);

  useEffect(() => { if (!loading && user) router.replace('/problems'); }, [loading, user, router]);
  useEffect(() => { if (countdown <= 0) return; const timer = setTimeout(() => setCountdown(countdown - 1), 1000); return () => clearTimeout(timer); }, [countdown]);

  async function sendCode() {
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/auth/send-otp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim() }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not send the code. Please try again.');
      setCountdown(60);
      setStep('verify');
      setTimeout(() => inputs.current[0]?.focus(), 0);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Something went wrong. Please try again.';
      if (step === 'account') setAccountErrors(previous => ({ ...previous, email: message }));
      else setError(message);
    }
    finally { setBusy(false); }
  }

  async function submitAccount(event: FormEvent) {
    event.preventDefault();
    const nextErrors = {
      name: name.trim() ? '' : 'Please enter your name.',
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? '' : 'Please enter a valid email address.',
      password: password.length >= 6 ? '' : 'Use at least 6 characters for your password.',
      terms: agreed ? '' : 'Please agree before continuing.',
    };
    setAccountErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;
    await sendCode();
  }

  async function verifyCode(event: FormEvent) {
    event.preventDefault(); setError('');
    const otp = digits.join('');
    if (otp.length !== 6) return setError('Enter the six-digit code from your email.');
    setBusy(true);
    try {
      const response = await fetch('/api/auth/verify-otp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim(), otp }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'This code could not be verified.');
      const result = await register({ name: name.trim(), email: email.trim(), password });
      if (!result.success) throw new Error(result.error || 'Account creation failed. Please try again.');
      trackProductEvent('Account Created');
      router.replace('/problems');
      router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Something went wrong. Please try again.'); }
    finally { setBusy(false); }
  }

  function updateDigit(index: number, value: string) {
    const digit = value.replace(/\D/g, '').slice(-1);
    setDigits(previous => previous.map((current, position) => position === index ? digit : current));
    setError('');
    if (digit && index < 5) inputs.current[index + 1]?.focus();
  }
  function handleKey(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Backspace' && !digits[index] && index > 0) inputs.current[index - 1]?.focus();
  }

  return <main className={styles.page}>
    <div className={styles.shell}>
      <div className={styles.formSide}>
        <div className={styles.formInner}>
          <div className={styles.mobileBrand}><Link href="/" className={styles.brand}><Image src="/logo-final.png" alt="" width={30} height={30} />PrepLeague<span>.</span></Link></div>
          <div key={step} className={styles.stage}>
          {step === 'account' ? <>
            <div className={styles.heading}><h1>Create an account</h1><p>Start practicing aptitude and reasoning.</p></div>
            <form onSubmit={submitAccount} className={styles.form} noValidate>
              <div className={styles.field}><label htmlFor="name">Name</label><input id="name" autoComplete="name" type="text" value={name} onChange={event => { setName(event.target.value); setAccountErrors(previous => ({ ...previous, name: '' })); }} aria-invalid={!!accountErrors.name} aria-describedby={accountErrors.name ? 'register-name-error' : undefined} placeholder="Your name" maxLength={100} required />{accountErrors.name && <p id="register-name-error" className={styles.fieldError} role="alert">{accountErrors.name}</p>}</div>
              <div className={styles.field}><label htmlFor="email">Email address</label><input id="email" autoComplete="email" type="email" value={email} onChange={event => { setEmail(event.target.value); setAccountErrors(previous => ({ ...previous, email: '' })); }} aria-invalid={!!accountErrors.email} aria-describedby={accountErrors.email ? 'register-email-error' : undefined} placeholder="you@example.com" required />{accountErrors.email && <p id="register-email-error" className={styles.fieldError} role="alert">{accountErrors.email}</p>}</div>
              <div className={styles.field}><label htmlFor="password">Password</label><div className={styles.passwordField}><input id="password" autoComplete="new-password" type={showPassword ? 'text' : 'password'} value={password} onChange={event => { setPassword(event.target.value); setAccountErrors(previous => ({ ...previous, password: '' })); }} aria-invalid={!!accountErrors.password} aria-describedby={accountErrors.password ? 'register-password-error' : undefined} placeholder="At least 6 characters" minLength={6} maxLength={128} required /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>{accountErrors.password && <p id="register-password-error" className={styles.fieldError} role="alert">{accountErrors.password}</p>}</div>
              <div><label className={styles.terms}><input type="checkbox" checked={agreed} onChange={event => { setAgreed(event.target.checked); setAccountErrors(previous => ({ ...previous, terms: '' })); }} aria-invalid={!!accountErrors.terms} aria-describedby={accountErrors.terms ? 'register-terms-error' : undefined} /><span>I agree to the <Link href="/terms">Terms of Service</Link> and <Link href="/privacy">Privacy Policy</Link>.</span></label>{accountErrors.terms && <p id="register-terms-error" className={styles.fieldError} role="alert">{accountErrors.terms}</p>}</div>
              <button className={styles.submit} type="submit" disabled={busy}>{busy ? 'Sending code…' : 'Continue'}<ArrowRight size={18} /></button>
            </form>
            <p className={styles.switch}>Already have an account? <Link href="/login">Log in</Link></p>
          </> : <>
            <button type="button" className={styles.backStep} onClick={() => { setStep('account'); setError(''); }}><ArrowLeft size={17} /> Back to account details</button>
            <div className={styles.heading}><h1>Check your inbox</h1><p>Enter the six-digit code sent to <strong>{email}</strong>.</p></div>
            <form onSubmit={verifyCode} className={styles.form}>
              <div className={styles.codeInputs} aria-label="Six-digit email code">{digits.map((digit, index) => <input key={index} ref={element => { inputs.current[index] = element; }} aria-label={`Digit ${index + 1}`} type="text" inputMode="numeric" autoComplete={index === 0 ? 'one-time-code' : 'off'} maxLength={1} value={digit} onChange={event => updateDigit(index, event.target.value)} onKeyDown={event => handleKey(index, event)} onPaste={event => { const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6); if (pasted.length === 6) { event.preventDefault(); setDigits(pasted.split('')); inputs.current[5]?.focus(); } }} />)}</div>
              {error && <p className={styles.fieldError} role="alert">{error}</p>}
              <button className={styles.submit} type="submit" disabled={busy || digits.join('').length !== 6}>{busy ? 'Creating account…' : 'Verify and create account'}<ArrowRight size={18} /></button>
            </form>
            <p className={styles.switch}>{countdown > 0 ? `Resend code in ${countdown}s` : <button type="button" onClick={() => { setDigits(['', '', '', '', '', '']); void sendCode(); }} disabled={busy}>Send a new code</button>}</p>
          </>}
          </div>
          <Link className={styles.homeLink} href="/"><ArrowLeft size={16} /> Back to home</Link>
        </div>
      </div>
    </div>
  </main>;
}
