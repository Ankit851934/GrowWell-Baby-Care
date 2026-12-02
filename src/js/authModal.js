import {
  createUserWithEmailAndPassword,
  RecaptchaVerifier,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { auth, googleProvider } from './firebase.js';
import { icon } from './icons.js';
import { escapeHtml, normalizePhone } from './validation.js';

function formatAuthError(err) {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('auth/operation-not-allowed')) {
    return 'This sign-in provider is not yet enabled in Firebase Console -> Authentication -> Sign-in method. Enable Email/Password and Phone providers there, or sign in with Google.';
  }
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
    return 'Invalid email or password. Please check your credentials and try again.';
  }
  if (raw.includes('auth/user-not-found')) {
    return 'No account found with this email. Switch to Create Account to register.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'An account already exists with this email. Switch to Sign In.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'Please choose a stronger password (at least 6 characters).';
  }
  if (raw.includes('auth/invalid-phone-number')) {
    return 'Please enter a valid mobile number with country code (e.g., +91 9876543210).';
  }
  if (raw.includes('auth/invalid-verification-code')) {
    return 'The OTP entered is incorrect. Please check the SMS code and try again.';
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return '';
  }
  return raw;
}

export function openAuthModal({ onAuthenticated }) {
  let portalMode = 'parent';
  let clinicName = '';
  let authTab = 'google';
  let emailMode = 'signin';
  let fullName = '';
  let email = '';
  let password = '';
  let phoneInput = '';
  let otpCode = '';
  let confirmationResult = null;
  let recaptchaVerifier = null;
  let loading = false;
  let error = '';
  let infoMsg = '';

  let animatedOnce = false;

  const backdrop = document.createElement('div');
  backdrop.className =
    'fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 overflow-y-auto gw-backdrop-in';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-labelledby', 'auth-modal-title');
  document.body.appendChild(backdrop);

  const cleanup = () => {
    if (recaptchaVerifier) {
      try {
        recaptchaVerifier.clear();
      } catch {
        // ignore
      }
      recaptchaVerifier = null;
    }
    backdrop.remove();
  };

  const render = () => {
    const enterClass = animatedOnce ? '' : 'gw-panel-in';
    animatedOnce = true;
    backdrop.innerHTML = `
      <div class="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 sm:p-7 my-8 ${enterClass}">
        <div class="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 id="auth-modal-title" class="font-display text-lg font-bold text-slate-900">
              Sign in to GrowWell Baby Care
            </h2>
            <p class="text-xs text-slate-500 mt-0.5">
              Choose your portal role and sign in with Google, Email, or Mobile OTP
            </p>
          </div>
          <button
            type="button"
            data-auth-close
            aria-label="Close sign-in dialog"
            class="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
          >
            ${icon('x', 'w-5 h-5')}
          </button>
        </div>

        <div class="mt-4 space-y-2.5">
          <span class="block text-xs font-medium text-slate-700">I am signing in as</span>
          <div class="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              data-role-btn="parent"
              class="flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold rounded-lg border transition-colors ${
                portalMode === 'parent'
                  ? 'bg-teal-50 border-teal-700 text-teal-900'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }"
            >
              ${icon('userRound', 'w-4 h-4')}
              <span>Parent / Caregiver</span>
            </button>
            <button
              type="button"
              data-role-btn="doctor"
              class="flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold rounded-lg border transition-colors ${
                portalMode === 'doctor'
                  ? 'bg-teal-50 border-teal-700 text-teal-900'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }"
            >
              ${icon('stethoscope', 'w-4 h-4')}
              <span>Doctor / Clinic</span>
            </button>
          </div>
          ${
            portalMode === 'doctor'
              ? `<input
                  type="text"
                  maxlength="120"
                  data-clinic-input
                  value="${escapeHtml(clinicName)}"
                  placeholder="Clinic or Hospital Name (e.g., Elgin Pediatric Wing)"
                  class="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />`
              : ''
          }
        </div>

        <div class="mt-5 grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
          ${[
            { id: 'google', label: 'Google' },
            { id: 'email', label: 'Email' },
            { id: 'phone', label: 'Mobile OTP' },
          ]
            .map(
              (t) => `
            <button
              type="button"
              data-auth-tab="${t.id}"
              class="py-1.5 px-2 text-xs font-medium rounded-md transition-colors ${
                authTab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }"
            >
              ${t.label}
            </button>
          `
            )
            .join('')}
        </div>

        ${
          error
            ? `<div class="mt-4 p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg leading-relaxed">${escapeHtml(error)}</div>`
            : ''
        }
        ${
          infoMsg
            ? `<div class="mt-4 p-3 text-xs text-teal-900 bg-teal-50 border border-teal-200 rounded-lg leading-relaxed">${escapeHtml(infoMsg)}</div>`
            : ''
        }

        ${
          authTab === 'google'
            ? `<div class="mt-5 space-y-4">
                <p class="text-xs text-slate-600 leading-relaxed">
                  Sign in securely with your Google account to manage baby profiles, vaccinations, growth records, and reminders.
                </p>
                <button
                  type="button"
                  data-google-btn
                  ${loading ? 'disabled' : ''}
                  class="w-full py-2.5 px-4 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors"
                >
                  ${loading ? 'Connecting...' : 'Continue with Google'}
                </button>
              </div>`
            : ''
        }

        ${
          authTab === 'email'
            ? `<form data-email-form class="mt-5 space-y-3.5">
                <div class="flex items-center justify-between text-xs">
                  <span class="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                    ${icon('mail', 'w-3.5 h-3.5 text-teal-700')}
                    <span>${emailMode === 'signin' ? 'Sign in with Email' : 'Create New Account'}</span>
                  </span>
                  <button type="button" data-toggle-email-mode class="font-medium text-teal-800 hover:underline">
                    ${emailMode === 'signin' ? 'Need an account? Sign up' : 'Already registered? Sign in'}
                  </button>
                </div>

                ${
                  emailMode === 'signup'
                    ? `<div>
                        <label class="block text-xs text-slate-600 mb-1">
                          ${portalMode === 'doctor' ? 'Doctor Full Name' : 'Parent / Caregiver Name'}
                        </label>
                        <input
                          type="text"
                          required
                          maxlength="100"
                          data-fullname-input
                          value="${escapeHtml(fullName)}"
                          placeholder="${portalMode === 'doctor' ? 'Dr. R. Sharma' : 'Priya Verma'}"
                          class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                        />
                      </div>`
                    : ''
                }

                <div>
                  <label class="block text-xs text-slate-600 mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    data-email-input
                    value="${escapeHtml(email)}"
                    placeholder="name@example.com"
                    class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                </div>

                <div>
                  <div class="flex items-center justify-between mb-1">
                    <label class="block text-xs text-slate-600">Password</label>
                    ${
                      emailMode === 'signin'
                        ? `<button type="button" data-reset-pw class="text-xs text-teal-800 hover:underline">Forgot password?</button>`
                        : ''
                    }
                  </div>
                  <input
                    type="password"
                    required
                    minlength="6"
                    data-password-input
                    value="${escapeHtml(password)}"
                    placeholder="Minimum 6 characters"
                    class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                </div>

                <button
                  type="submit"
                  ${loading ? 'disabled' : ''}
                  class="w-full py-2.5 px-4 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors"
                >
                  ${loading ? 'Authenticating...' : emailMode === 'signin' ? 'Sign In' : 'Create Account'}
                </button>
              </form>`
            : ''
        }

        ${
          authTab === 'phone'
            ? `<div class="mt-5 space-y-3.5">
                ${
                  !confirmationResult
                    ? `<form data-send-otp-form class="space-y-3.5">
                        <div>
                          <label class="block text-xs text-slate-600 mb-1">Your Name (optional for returning users)</label>
                          <input
                            type="text"
                            maxlength="100"
                            data-fullname-input
                            value="${escapeHtml(fullName)}"
                            placeholder="${portalMode === 'doctor' ? 'Dr. R. Sharma' : 'Parent Name'}"
                            class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                          />
                        </div>
                        <div>
                          <label class="block text-xs text-slate-600 mb-1">
                            Mobile Number (with country code or 10-digit Indian mobile)
                          </label>
                          <div class="relative">
                            <span class="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2">${icon('phone', 'w-4 h-4')}</span>
                            <input
                              type="tel"
                              required
                              data-phone-input
                              value="${escapeHtml(phoneInput)}"
                              placeholder="+91 9876543210"
                              class="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm font-mono tabular-nums"
                            />
                          </div>
                        </div>
                        <button
                          type="submit"
                          ${loading ? 'disabled' : ''}
                          class="w-full py-2.5 px-4 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors"
                        >
                          ${loading ? 'Sending OTP...' : 'Send Verification OTP'}
                        </button>
                      </form>`
                    : `<form data-verify-otp-form class="space-y-3.5">
                        <div>
                          <label class="block text-xs text-slate-600 mb-1">6-Digit OTP Code</label>
                          <input
                            type="text"
                            required
                            maxlength="6"
                            data-otp-input
                            value="${escapeHtml(otpCode)}"
                            placeholder="123456"
                            class="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono tabular-nums tracking-widest"
                          />
                        </div>
                        <div class="flex items-center gap-2">
                          <button type="button" data-change-phone class="px-3 py-2.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg">
                            Change Number
                          </button>
                          <button
                            type="submit"
                            ${loading ? 'disabled' : ''}
                            class="flex-1 py-2.5 px-4 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors"
                          >
                            ${loading ? 'Verifying...' : 'Verify OTP & Sign In'}
                          </button>
                        </div>
                      </form>`
                }
                <div id="gw-recaptcha-container"></div>
              </div>`
            : ''
        }

        <div class="mt-5 pt-4 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-500">
          ${icon('shieldCheck', 'w-4 h-4 text-teal-700 shrink-0')}
          <span>Protected by Firebase Authentication &amp; private record access rules.</span>
        </div>
      </div>
    `;

    backdrop.querySelector('[data-auth-close]')?.addEventListener('click', cleanup);
    backdrop.querySelectorAll('[data-role-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        portalMode = btn.getAttribute('data-role-btn');
        render();
      });
    });
    backdrop.querySelector('[data-clinic-input]')?.addEventListener('input', (e) => {
      clinicName = e.target.value;
    });
    backdrop.querySelectorAll('[data-auth-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        authTab = btn.getAttribute('data-auth-tab');
        error = '';
        infoMsg = '';
        render();
      });
    });
    backdrop.querySelector('[data-toggle-email-mode]')?.addEventListener('click', () => {
      emailMode = emailMode === 'signin' ? 'signup' : 'signin';
      render();
    });
    backdrop.querySelector('[data-fullname-input]')?.addEventListener('input', (e) => {
      fullName = e.target.value;
    });
    backdrop.querySelector('[data-email-input]')?.addEventListener('input', (e) => {
      email = e.target.value;
    });
    backdrop.querySelector('[data-password-input]')?.addEventListener('input', (e) => {
      password = e.target.value;
    });
    backdrop.querySelector('[data-phone-input]')?.addEventListener('input', (e) => {
      phoneInput = e.target.value;
    });
    backdrop.querySelector('[data-otp-input]')?.addEventListener('input', (e) => {
      otpCode = e.target.value;
    });

    backdrop.querySelector('[data-google-btn]')?.addEventListener('click', async () => {
      error = '';
      infoMsg = '';
      loading = true;
      render();
      try {
        onAuthenticated({
          portalMode,
          clinicName: portalMode === 'doctor' ? clinicName.trim() : '',
        });
        await signInWithPopup(auth, googleProvider);
        cleanup();
      } catch (err) {
        const msg = formatAuthError(err);
        if (msg) error = msg;
        loading = false;
        render();
      }
    });

    backdrop.querySelector('[data-reset-pw]')?.addEventListener('click', async () => {
      error = '';
      infoMsg = '';
      if (!email.trim()) {
        error = 'Enter your email address first to receive a password reset link.';
        render();
        return;
      }
      loading = true;
      render();
      try {
        await sendPasswordResetEmail(auth, email.trim());
        infoMsg = 'Password reset link sent to your email address.';
      } catch (err) {
        error = formatAuthError(err);
      } finally {
        loading = false;
        render();
      }
    });

    backdrop.querySelector('[data-email-form]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      error = '';
      infoMsg = '';
      loading = true;
      render();
      try {
        onAuthenticated({
          portalMode,
          clinicName: portalMode === 'doctor' ? clinicName.trim() : '',
          displayName: fullName.trim() || undefined,
        });
        if (emailMode === 'signup') {
          const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
          if (fullName.trim()) {
            await updateProfile(cred.user, { displayName: fullName.trim() });
          }
          try {
            await sendEmailVerification(cred.user);
          } catch {
            // non-blocking
          }
        } else {
          await signInWithEmailAndPassword(auth, email.trim(), password);
        }
        cleanup();
      } catch (err) {
        error = formatAuthError(err);
        loading = false;
        render();
      }
    });

    backdrop.querySelector('[data-send-otp-form]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      error = '';
      infoMsg = '';
      const formattedPhone = normalizePhone(phoneInput);
      if (!formattedPhone || !/^\+\d{10,15}$/.test(formattedPhone)) {
        error = 'Enter a valid 10-digit mobile number or include country code (e.g., +919876543210).';
        render();
        return;
      }
      loading = true;
      render();
      try {
        const rcContainer = backdrop.querySelector('#gw-recaptcha-container');
        if (!recaptchaVerifier && rcContainer) {
          recaptchaVerifier = new RecaptchaVerifier(auth, rcContainer, { size: 'invisible' });
        }
        confirmationResult = await signInWithPhoneNumber(auth, formattedPhone, recaptchaVerifier);
        infoMsg = `OTP sent to ${formattedPhone}. Enter the 6-digit code below.`;
      } catch (err) {
        if (recaptchaVerifier) {
          try {
            recaptchaVerifier.clear();
          } catch {
            // ignore
          }
          recaptchaVerifier = null;
        }
        error = formatAuthError(err);
      } finally {
        loading = false;
        render();
      }
    });

    backdrop.querySelector('[data-change-phone]')?.addEventListener('click', () => {
      confirmationResult = null;
      otpCode = '';
      infoMsg = '';
      render();
    });

    backdrop.querySelector('[data-verify-otp-form]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!confirmationResult) return;
      error = '';
      loading = true;
      render();
      try {
        onAuthenticated({
          portalMode,
          clinicName: portalMode === 'doctor' ? clinicName.trim() : '',
          displayName: fullName.trim() || undefined,
        });
        const cred = await confirmationResult.confirm(otpCode.trim());
        if (fullName.trim()) {
          await updateProfile(cred.user, { displayName: fullName.trim() });
        }
        cleanup();
      } catch (err) {
        error = formatAuthError(err);
        loading = false;
        render();
      }
    });
  };

  render();
}
