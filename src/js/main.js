import { onAuthStateChanged, signOut } from 'firebase/auth';
import { openAuthModal } from './authModal.js';
import { auth } from './firebase.js';
import { syncUserProfile } from './firestoreService.js';
import { icon } from './icons.js';
import { renderLandingPage } from './landingView.js';
import { escapeHtml } from './validation.js';
import { mountWorkspace } from './workspaceView.js';

const appRoot = document.getElementById('app');
let pendingPrefs = null;
let unmountWorkspace = null;
let fatalShown = false;

function renderFatalError(err) {
  if (fatalShown || !appRoot) return;
  fatalShown = true;
  if (unmountWorkspace) {
    unmountWorkspace();
    unmountWorkspace = null;
  }

  let readable = err instanceof Error ? err.message : String(err || '');
  try {
    const parsed = JSON.parse(readable);
    if (parsed && typeof parsed.error === 'string') {
      readable = `Database access error (${parsed.operationType || 'operation'}): ${parsed.error}`;
    }
  } catch {
    // keep raw message
  }

  appRoot.innerHTML = `
    <div class="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div class="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8">
        <div class="flex items-center gap-3 text-red-700 mb-4">
          ${icon('alertTriangle', 'w-6 h-6 shrink-0')}
          <h1 class="text-xl font-semibold text-slate-900">Something interrupted the session</h1>
        </div>
        <p class="text-sm text-slate-600 leading-relaxed mb-6 break-words">
          ${escapeHtml(readable || 'An unexpected error occurred while syncing health records.')}
        </p>
        <button
          type="button"
          data-reload-portal
          class="inline-flex items-center gap-2 px-4 py-2.5 bg-teal-700 text-white text-sm font-medium rounded-lg hover:bg-teal-800 transition-colors"
        >
          ${icon('rotateCcw', 'w-4 h-4')}
          <span>Reload GrowWell Portal</span>
        </button>
      </div>
    </div>
  `;

  appRoot.querySelector('[data-reload-portal]')?.addEventListener('click', () => {
    window.location.reload();
  });
}

window.addEventListener('gw:fatal-error', (e) => {
  renderFatalError(e.detail);
});

const handleSignOut = async () => {
  try {
    await signOut(auth);
  } catch (err) {
    console.error('Sign out failed:', err);
  }
};

const handleOpenAuth = () => {
  openAuthModal({
    onAuthenticated: (prefs) => {
      pendingPrefs = prefs;
    },
  });
};

onAuthStateChanged(auth, async (currentUser) => {
  if (fatalShown || !appRoot) return;

  if (unmountWorkspace) {
    unmountWorkspace();
    unmountWorkspace = null;
  }

  if (currentUser) {
    try {
      await syncUserProfile(currentUser, pendingPrefs || undefined);
      pendingPrefs = null;
    } catch (err) {
      console.error('Profile sync error:', err);
    }
    unmountWorkspace = mountWorkspace(appRoot, {
      user: currentUser,
      onSignOut: handleSignOut,
    });
  } else {
    renderLandingPage(appRoot, {
      onSignIn: handleOpenAuth,
    });
  }
});
