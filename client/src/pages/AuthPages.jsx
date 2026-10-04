import { ArrowRight, Mail, Smartphone } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useStore } from '../context/StoreContext.jsx'
import { products } from '../data/products.js'
import { login, register, requestOtp, requestPasswordReset, resetPassword, verifyLoginOtp } from '../lib/authApi.js'

function AuthLayout({ eyebrow, title, description, children, useProductSlideshow = false, translucentPanel = false }) {
  return <section className={`auth-page page-shell${useProductSlideshow ? ' auth-slideshow-page' : ''}${translucentPanel ? ' auth-login-glass' : ''}`}>
  {useProductSlideshow && <div className="auth-background" aria-hidden="true">
      {products.slice(0, 5).map((product, index) => <div className="auth-background-slide" key={product.id} style={{ '--slide-image': `url("${product.image}")`, '--slide-index': index }} />)}
      <div className="auth-background-overlay" />
    </div>}
    <div className="auth-aside"><span className="eyebrow">Common Form / Members</span><h1>{title}</h1><p>{description}</p><div className="auth-aside-mark">CF<span>®</span></div></div><div className="auth-panel"><span className="eyebrow">{eyebrow}</span>{children}</div>
  </section>
}

function FormMessage({ error, message }) {
  if (error) return <p className="form-error" role="alert">{error}</p>
  if (message) return <p className="auth-message" role="status">{message}</p>
  return null
}

export function LoginPage() {
  const { setCustomer } = useStore()
  const location = useLocation()
  const navigate = useNavigate()
  const [method, setMethod] = useState('password')
  const [identifier, setIdentifier] = useState('')
  const [channel, setChannel] = useState('email')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState(location.state?.message ?? '')

  const changeMethod = (nextMethod) => {
    setMethod(nextMethod)
    setCodeSent(false)
    setError('')
    setMessage('')
  }

  const sendCode = async () => {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await requestOtp({ channel, identifier, purpose: 'login' })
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
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const session = method === 'password'
        ? await login({ identifier, password })
        : await verifyLoginOtp({ channel, identifier, code })
      setCustomer(session.user)
      navigate('/account')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return <AuthLayout eyebrow="Welcome back" title={<>A good place<br /><em>to come back.</em></>} description="Sign in to keep your orders, saved pieces, and details close." useProductSlideshow translucentPanel>
    <h2>Sign in to your account</h2>
    <p className="auth-subtitle">Choose how you'd like to continue.</p>
    <div className="auth-method-switch" role="group" aria-label="Sign-in method"><button type="button" className={method === 'password' ? 'active' : ''} onClick={() => changeMethod('password')}>Password</button><button type="button" className={method === 'otp' ? 'active' : ''} onClick={() => changeMethod('otp')}>One-time code</button></div>
    <form className="stacked-form" onSubmit={submit}>
      {method === 'otp' && <label className="field">Send code to<select value={channel} onChange={(event) => { setChannel(event.target.value); setCodeSent(false) }}><option value="email">Email</option><option value="phone">Phone</option></select></label>}
      <label className="field">{method === 'otp' ? channel === 'email' ? 'Email address' : 'Phone number (+country code)' : 'Email or phone number'}<input name="identifier" type="text" value={identifier} onChange={(event) => setIdentifier(event.target.value)} autoComplete="username" required /></label>
      {method === 'password' ? <><label className="field">Password<input name="password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required /></label><Link className="forgot-password-link" to="/forgot-password">Forgot password?</Link></> : codeSent && <label className="field">6-digit code<input name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength="6" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} autoComplete="one-time-code" required /></label>}
      {method === 'otp' && !codeSent && <button className="button button-outline code-request-button" type="button" onClick={sendCode} disabled={busy || !identifier.trim()}>{channel === 'email' ? <Mail size={15} /> : <Smartphone size={15} />} Send one-time code</button>}
      {method === 'otp' && codeSent && <button className="text-link resend-code" type="button" onClick={sendCode} disabled={busy}>Send another code</button>}
      <FormMessage error={error} message={message} />
      {(method === 'password' || codeSent) && <button className="button button-dark auth-submit" type="submit" disabled={busy}>{busy ? 'Please wait…' : method === 'password' ? 'Sign in' : 'Verify and sign in'} <ArrowRight size={17} /></button>}
    </form>
    <p className="auth-switch">New around here? <Link to="/register">Create an account</Link></p>
  </AuthLayout>
}

export function RegisterPage() {
  const { setCustomer } = useStore()
  const navigate = useNavigate()
  const [values, setValues] = useState({ name: '', email: '', phone: '', password: '', emailOtp: '', phoneOtp: '' })
  const [emailSent, setEmailSent] = useState(false)
  const [phoneSent, setPhoneSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const update = (event) => setValues((current) => ({ ...current, [event.target.name]: event.target.value }))

  const sendCode = async (channel) => {
    const identifier = channel === 'email' ? values.email : values.phone
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await requestOtp({ channel, identifier, purpose: 'register' })
      if (channel === 'email') setEmailSent(true)
      else setPhoneSent(true)
      setMessage(result.message)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const session = await register(values)
      setCustomer(session.user)
      navigate('/account')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return <AuthLayout eyebrow="Start here" title={<>Good to have<br /><em>you here.</em></>} description="Create your account to keep track of orders and the pieces you want to wear again." useProductSlideshow>
    <h2>Create your account</h2>
    <p className="auth-subtitle">Verify both contact details to get started.</p>
    <form className="stacked-form register-form" onSubmit={submit}>
      <label className="field">Full name<input name="name" value={values.name} onChange={update} autoComplete="name" minLength="2" required /></label>
      <div className="verified-field"><label className="field">Email address<input name="email" type="email" value={values.email} onChange={(event) => { update(event); setEmailSent(false) }} autoComplete="email" required /></label><button className="code-request-button" type="button" onClick={() => sendCode('email')} disabled={busy || !values.email.trim()}>{emailSent ? 'Resend' : 'Send code'}</button></div>
      <label className="field">Email verification code<input name="emailOtp" inputMode="numeric" pattern="[0-9]{6}" maxLength="6" value={values.emailOtp} onChange={(event) => update({ target: { name: 'emailOtp', value: event.target.value.replace(/\D/g, '').slice(0, 6) } })} autoComplete="one-time-code" required /></label>
      <div className="verified-field"><label className="field">Phone number<input name="phone" type="tel" placeholder="+14155550123" value={values.phone} onChange={(event) => { update(event); setPhoneSent(false) }} autoComplete="tel" required /></label><button className="code-request-button" type="button" onClick={() => sendCode('phone')} disabled={busy || !values.phone.trim()}>{phoneSent ? 'Resend' : 'Send code'}</button></div>
      <label className="field">Phone verification code<input name="phoneOtp" inputMode="numeric" pattern="[0-9]{6}" maxLength="6" value={values.phoneOtp} onChange={(event) => setValues((current) => ({ ...current, phoneOtp: event.target.value.replace(/\D/g, '').slice(0, 6) }))} autoComplete="one-time-code" required /></label>
      <label className="field">Password <span className="field-hint">12 characters minimum</span><input name="password" type="password" value={values.password} onChange={update} autoComplete="new-password" minLength="12" maxLength="128" required /></label>
      <FormMessage error={error} message={message} />
      <button className="button button-dark auth-submit" type="submit" disabled={busy || !emailSent || !phoneSent}>{busy ? 'Please wait…' : 'Verify and create account'} <ArrowRight size={17} /></button>
    </form>
    <p className="auth-switch">Already part of the club? <Link to="/login">Sign in</Link></p>
  </AuthLayout>
}

export function ForgotPasswordPage() {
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

  const sendCode = async () => {
    setBusy(true)
    setError('')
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
    try {
      await resetPassword({ channel, identifier, code, password })
      navigate('/login', { state: { message: 'Password reset. Sign in with your new password.' } })
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return <AuthLayout eyebrow="Account recovery" title={<>A fresh start<br /><em>from here.</em></>} description="Verify your email or phone and choose a new password." useProductSlideshow translucentPanel>
    <h2>Reset your password</h2>
    <p className="auth-subtitle">We'll send a one-time code to a verified contact.</p>
    <form className="stacked-form" onSubmit={submit}>
      <label className="field">Send code to<select value={channel} onChange={(event) => { setChannel(event.target.value); setCodeSent(false) }}><option value="email">Email</option><option value="phone">Phone</option></select></label>
      <label className="field">{channel === 'email' ? 'Email address' : 'Phone number (+country code)'}<input value={identifier} onChange={(event) => { setIdentifier(event.target.value); setCodeSent(false) }} autoComplete={channel === 'email' ? 'email' : 'tel'} required /></label>
      {!codeSent && <button className="button button-outline code-request-button" type="button" onClick={sendCode} disabled={busy || !identifier.trim()}>{channel === 'email' ? <Mail size={15} /> : <Smartphone size={15} />} Send reset code</button>}
      {codeSent && <><label className="field">6-digit code<input inputMode="numeric" pattern="[0-9]{6}" maxLength="6" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} autoComplete="one-time-code" required /></label><label className="field">New password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength="12" maxLength="128" required /></label><label className="field">Confirm new password<input type="password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="new-password" minLength="12" maxLength="128" required /></label><button className="button button-dark auth-submit" type="submit" disabled={busy}>{busy ? 'Please wait…' : 'Reset password'} <ArrowRight size={17} /></button></>}
      <FormMessage error={error} message={message} />
    </form>
    <p className="auth-switch"><Link to="/login">Back to sign in</Link></p>
  </AuthLayout>
}