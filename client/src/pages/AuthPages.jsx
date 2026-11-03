import { ArrowRight, Eye, EyeOff, Mail, Smartphone } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useStore } from '../context/useStore.js'
import { login, register, requestPasswordReset, resetPassword } from '../lib/authApi.js'

function AuthLayout({ eyebrow, children, className = '' }) {
  return <section className={`auth-page auth-page-compact page-shell ${className}`}>
    <div className="auth-panel auth-panel-compact">
      <Link className="auth-card-brand" to="/" aria-label="YaariFits home">YAARI FITS<span>MEMBERS</span></Link>
      {eyebrow && <span className="eyebrow">{eyebrow}</span>}
      {children}
    </div>
  </section>
}

function PasswordField({ label, value, onChange, autoComplete, minLength, maxLength, hint }) {
  const [visible, setVisible] = useState(false)
  return <label className="field auth-password-field">
    <span className="auth-password-label">{label}{hint && <small className="field-hint">{hint}</small>}</span>
    <span className="auth-password-input">
      <input type={visible ? 'text' : 'password'} value={value} onChange={onChange} autoComplete={autoComplete} minLength={minLength} maxLength={maxLength} required />
      <button className="auth-password-toggle" type="button" onClick={() => setVisible((current) => !current)} aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible}>
        {visible ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </span>
  </label>
}

function FormMessage({ error, message }) {
  if (error) return <p className="form-error" role="alert">{error}</p>
  if (message) return <p className="auth-message" role="status">{message}</p>
  return null
}

export function LoginPage() {
  const { authLoading, setCustomer } = useStore()
  const location = useLocation()
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event) => {
    event.preventDefault()
    if (authLoading) return
    setBusy(true)
    setError('')
    try {
      const session = await login({ identifier: username, password })
      setCustomer(session.user)
      navigate(location.state?.from === '/checkout' ? '/checkout' : '/', { replace: true, state: { loginSuccess: true } })
    } catch (requestError) {
      setError(requestError.status === 401 ? 'Incorrect username or password.' : requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return <AuthLayout className="auth-login-page">
    <h1 className="auth-title">Sign in</h1>
    <form className="stacked-form" onSubmit={submit}>
      <label className="field">Email address or phone number<input name="identifier" type="text" placeholder="Email address" value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" required /></label>
      <label className="field auth-password-field"><span>Password</span><span className="auth-password-input"><input name="password" type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required /><button className="auth-password-toggle" type="button" onClick={() => setShowPassword((current) => !current)} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></label>
      <Link className="forgot-password-link" to="/forgot-password">Forgot Password?</Link>
      <FormMessage error={error} message={location.state?.message} />
      <button className="button button-dark auth-submit" type="submit" disabled={busy || authLoading}>{authLoading ? 'Checking session…' : busy ? 'Signing in…' : 'Sign In'}</button>
    </form>
    <p className="auth-switch">New to YAARI FITS? <Link to="/register">Create an account</Link></p>
  </AuthLayout>
}

export function RegisterPage() {
  const { authLoading, setCustomer } = useStore()
  const location = useLocation()
  const navigate = useNavigate()
  const [values, setValues] = useState({ email: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event) => {
    event.preventDefault()
    if (authLoading) return
    setBusy(true)
    setError('')
    try {
      const session = await register(values)
      setCustomer(session.user)
      navigate(location.state?.from === '/checkout' ? '/checkout' : '/', {
        replace: true,
        state: { loginSuccess: true, successMessage: 'Account created successfully!' },
      })
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return <AuthLayout eyebrow="Join the community">
    <h1 className="auth-title">Create your account</h1>
    <p className="auth-subtitle">Create your YAARI FITS account with your email and password.</p>
    <form className="stacked-form register-form register-form-grid" onSubmit={submit}>
      <label className="field">Email address<input name="email" type="email" value={values.email} onChange={(event) => setValues((current) => ({ ...current, email: event.target.value }))} autoComplete="email" maxLength="254" required /></label>
      <PasswordField label="Password" value={values.password} onChange={(event) => setValues((current) => ({ ...current, password: event.target.value }))} autoComplete="new-password" minLength="12" maxLength="128" hint="12 characters minimum" />
      <FormMessage error={error} />
      <button className="button button-dark auth-submit" type="submit" disabled={busy || authLoading || values.password.length < 12}>{authLoading ? 'Checking session…' : busy ? 'Creating account…' : 'Create Account'} <ArrowRight size={17} /></button>
    </form>
    <p className="auth-switch">Already have an account? <Link to="/login">Sign In</Link></p>
  </AuthLayout>
}

export function ForgotPasswordPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const [channel, setChannel] = useState('email')
  const [identifier, setIdentifier] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const resetStep = () => {
    setCodeSent(false)
    setCode('')
    setPassword('')
    setConfirmation('')
    setError('')
    setMessage('')
  }

  const sendCode = async () => {
    setBusy(true)
    setError('')
    setMessage('')
    setCode('')
    setPassword('')
    setConfirmation('')
    try {
      const result = await requestPasswordReset({ channel, identifier })
      setCodeSent(true)
      setMessage(result.message)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const submit = async (event) => {
    event.preventDefault()
    if (password !== confirmation) {
      setError('Passwords do not match.')
      return
    }
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await resetPassword({ channel, identifier, code, password })
      navigate('/login', { state: { ...location.state, message: 'Password reset. Sign in with your new password.' } })
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const passwordStepReady = codeSent && code.length === 6

  return <AuthLayout eyebrow="Account recovery">
    <h1 className="auth-title">Reset your password</h1>
    <p className="auth-subtitle">Verify a contact to choose a new password.</p>
    <form className="stacked-form" onSubmit={submit}>
      <div className="auth-recovery-contact">
        <label className="field">Verification method<select value={channel} onChange={(event) => { setChannel(event.target.value); resetStep() }}><option value="email">Email</option><option value="phone">Phone</option></select></label>
        <label className="field">{channel === 'email' ? 'Email address' : 'Phone number (+country code)'}<input type={channel === 'email' ? 'email' : 'tel'} value={identifier} onChange={(event) => { setIdentifier(event.target.value); resetStep() }} autoComplete={channel === 'email' ? 'email' : 'tel'} required /></label>
      </div>
      {!codeSent && <button className="button button-outline code-request-button" type="button" onClick={sendCode} disabled={busy || !identifier.trim()}>{channel === 'email' ? <Mail size={15} /> : <Smartphone size={15} />} {busy ? 'Sending…' : 'Send reset code'}</button>}
      {codeSent && <>
        <label className="field">6-digit verification code<input inputMode="numeric" pattern="[0-9]{6}" maxLength="6" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} autoComplete="one-time-code" required /></label>
        <button className="text-link resend-code" type="button" onClick={sendCode} disabled={busy}>Send another code</button>
      </>}
      {passwordStepReady && <>
        <PasswordField label="New password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength="12" maxLength="128" hint="12 characters minimum" />
        <PasswordField label="Confirm new password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="new-password" minLength="12" maxLength="128" />
        {confirmation && password !== confirmation && <p className="auth-password-mismatch" role="alert">Passwords do not match.</p>}
        <p className="auth-verification-note">The code is verified securely when you reset your password.</p>
        <button className="button button-dark auth-submit" type="submit" disabled={busy || password.length < 12 || confirmation.length < 12 || password !== confirmation}>{busy ? 'Please wait…' : 'Reset password'} <ArrowRight size={17} /></button>
      </>}
      <FormMessage error={error} message={message} />
    </form>
    <p className="auth-switch"><Link to="/login" state={location.state}>Back to sign in</Link></p>
  </AuthLayout>
}
