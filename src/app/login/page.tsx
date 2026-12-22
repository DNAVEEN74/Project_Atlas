'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import styles from '../auth.module.css';

export default function LoginPage() {
  const router = useRouter();
  const { login, user, loading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!loading && user) router.replace('/problems'); }, [loading, user, router]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || loading) return;
    setEmailError(''); setPasswordError('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setEmailError('Please enter a valid email address.'); return; }
    if (!password) { setPasswordError('Please enter your password.'); return; }
    setBusy(true);
    try {
      const result = await login(email.trim(), password);
      if (!result.success) { setPasswordError(result.error || 'Could not sign in. Please try again.'); return; }
      router.replace('/problems'); router.refresh();
    } catch { setPasswordError('Could not sign in. Please try again.'); }
    finally { setBusy(false); }
  }

  return <main className={styles.page}>
    <div className={styles.shell}>
      <div className={styles.formSide}>
        <div className={`${styles.formInner} ${styles.stage}`}>
          <div className={styles.mobileBrand}><Link href="/" className={styles.brand}><Image src="/logo-final.png" alt="" width={30} height={30} />PrepLeague<span>.</span></Link></div>
          <div className={styles.heading}><h1>Log in to PrepLeague</h1></div>
          <form className={styles.form} onSubmit={submit} noValidate>
            <div className={styles.field}><label htmlFor="email">Email address</label><input id="email" autoComplete="email" type="email" value={email} onChange={event => { setEmail(event.target.value); setEmailError(''); setPasswordError(''); }} aria-invalid={!!emailError} aria-describedby={emailError ? 'login-email-error' : undefined} placeholder="you@example.com" required />{emailError && <p id="login-email-error" className={styles.fieldError} role="alert">{emailError}</p>}</div>
            <div className={styles.field}><div className={styles.labelRow}><label htmlFor="password">Password</label><Link href="/forgot-password">Forgot password?</Link></div><div className={styles.passwordField}><input id="password" autoComplete="current-password" type={showPassword ? 'text' : 'password'} value={password} onChange={event => { setPassword(event.target.value); setPasswordError(''); }} aria-invalid={!!passwordError} aria-describedby={passwordError ? 'login-password-error' : undefined} placeholder="Your password" required /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>{passwordError && <p id="login-password-error" className={styles.fieldError} role="alert">{passwordError}</p>}</div>
            <button className={styles.submit} type="submit" disabled={busy || loading}>{busy ? 'Signing in…' : 'Log in'}<ArrowRight size={18} /></button>
          </form>
          <p className={styles.switch}>New to PrepLeague? <Link href="/register">Create an account</Link></p>
          <Link className={styles.homeLink} href="/"><ArrowLeft size={16} /> Back to home</Link>
        </div>
      </div>
    </div>
  </main>;
}
