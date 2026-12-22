// Sign-in is optional and not connected yet.
//
// Calm works fully without an account: settings are saved on this device.
// Sign-in may later be shared with Saorsa (saorsa.space, PocketBase), or Calm
// may get its own. It will NOT be shared with Simon's Tools (a private admin area).
//
// When a provider is chosen, implement it here and set `enabled: true`.
// The "Sign in" button, the sign-in overlay and the account menu from the
// Phase 4 designs appear only when it is enabled.

export interface AuthProvider {
  enabled: boolean;
  /** Returns the signed-in user's display name, or null. */
  currentUser(): Promise<string | null>;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
}

export const auth: AuthProvider = {
  enabled: false,
  async currentUser() { return null; },
  async signIn() { /* not connected yet */ },
  async signOut() { /* not connected yet */ },
};
