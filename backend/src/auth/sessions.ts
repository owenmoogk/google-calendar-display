import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

/** A Google account and its tokens, shared by all of its sessions. */
export type Account = {
  /** Google's stable user id (`sub`). */
  id: string;
  email: string;
  name?: string;
  picture?: string;
  accessToken: string;
  /** ms epoch */
  accessExpiresAt?: number;
  refreshToken?: string;
};

/** One signed-in browser or display. */
export type Session = {
  id: string;
  accountId: string;
  createdAt: number;
  lastUsedAt: number;
};

/**
 * Sessions slide: each use pushes this out again, so a display that's always
 * on never signs itself out.
 */
const SESSION_IDLE_LIFETIME = 180 * 24 * 60 * 60 * 1000;
/** lastUsedAt is saved at most this often, so polling doesn't rewrite the file. */
const TOUCH_INTERVAL = 6 * 60 * 60 * 1000;

type FileContents = { accounts: Account[]; sessions: Session[] };

function encrypt(key: Buffer, plaintext: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
}

function decrypt(key: Buffer, encoded: string) {
  const raw = Buffer.from(encoded, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([
    decipher.update(raw.subarray(28)),
    decipher.final(),
  ]).toString('utf8');
}

export function sessionExpiresAt(session: Session) {
  return session.lastUsedAt + SESSION_IDLE_LIFETIME;
}

/**
 * In-memory accounts and sessions, persisted to one AES-256-GCM encrypted
 * file so a restart or deploy does not sign anyone out. Google tokens never
 * reach the browser.
 */
export class SessionStore {
  private readonly accounts = new Map<string, Account>();
  private readonly sessions = new Map<string, Session>();
  private saving: Promise<void> = Promise.resolve();

  private constructor(
    private readonly file: string | null,
    private readonly key: Buffer
  ) {}

  static async open(file: string | null, key: Buffer) {
    const store = new SessionStore(file, key);
    if (file) {
      try {
        const encoded = await readFile(file, 'utf8');
        const contents = JSON.parse(
          decrypt(key, encoded.trim())
        ) as FileContents;
        for (const account of contents.accounts) {
          store.accounts.set(account.id, account);
        }
        for (const session of contents.sessions) {
          store.sessions.set(session.id, session);
        }
        store.prune();
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
          console.warn(
            'Could not read sessions file, starting with none:',
            error
          );
        }
      }
    }
    return store;
  }

  /** The live session with this id, and its account. */
  get(id: string | undefined) {
    if (!id) return undefined;
    const session = this.sessions.get(id);
    if (!session) return undefined;
    // constant-time compare on the id we were handed
    const a = Buffer.from(id);
    const b = Buffer.from(session.id);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return undefined;
    const account = this.accounts.get(session.accountId);
    if (!account || sessionExpiresAt(session) < Date.now()) {
      this.delete(id);
      return undefined;
    }
    return { session, account };
  }

  /** Records a use; true if the session's expiry moved (re-send the cookie). */
  touch(session: Session) {
    const now = Date.now();
    if (now - session.lastUsedAt < TOUCH_INTERVAL) return false;
    session.lastUsedAt = now;
    this.save();
    return true;
  }

  /** Adds or updates an account, keeping its refresh token if Google sent none. */
  saveAccount(account: Account) {
    const current = this.accounts.get(account.id);
    const next = {
      ...account,
      refreshToken: account.refreshToken ?? current?.refreshToken,
    };
    this.accounts.set(account.id, next);
    this.save();
    return next;
  }

  updateAccount(id: string, patch: Partial<Omit<Account, 'id'>>) {
    const current = this.accounts.get(id);
    if (!current) return undefined;
    const next = { ...current, ...patch };
    this.accounts.set(id, next);
    this.save();
    return next;
  }

  /** Drops an account (its tokens stopped working) and all of its sessions. */
  deleteAccount(id: string) {
    this.accounts.delete(id);
    for (const [sessionId, session] of this.sessions) {
      if (session.accountId === id) this.sessions.delete(sessionId);
    }
    this.save();
  }

  create(accountId: string) {
    const now = Date.now();
    const session: Session = {
      id: randomBytes(32).toString('base64url'),
      accountId,
      createdAt: now,
      lastUsedAt: now,
    };
    this.sessions.set(session.id, session);
    this.save();
    return session;
  }

  /**
   * Ends a session. Returns the account if that was its last session, so the
   * caller can revoke the Google token; the account is then forgotten.
   */
  delete(id: string) {
    const session = this.sessions.get(id);
    if (!session) return undefined;
    this.sessions.delete(id);
    const stillUsed = [...this.sessions.values()].some(
      (other) => other.accountId === session.accountId
    );
    const account = this.accounts.get(session.accountId);
    if (!stillUsed) this.accounts.delete(session.accountId);
    this.save();
    return stillUsed ? undefined : account;
  }

  /** Resolves once everything written so far is on disk. */
  async flush() {
    await this.saving;
  }

  private prune() {
    const now = Date.now();
    for (const [id, session] of this.sessions) {
      if (sessionExpiresAt(session) < now) this.sessions.delete(id);
    }
    const used = new Set(
      [...this.sessions.values()].map((session) => session.accountId)
    );
    for (const id of this.accounts.keys()) {
      if (!used.has(id)) this.accounts.delete(id);
    }
  }

  private save() {
    const file = this.file;
    if (!file) return;
    this.saving = this.saving.then(async () => {
      try {
        this.prune();
        const contents: FileContents = {
          accounts: [...this.accounts.values()],
          sessions: [...this.sessions.values()],
        };
        const encoded = encrypt(this.key, JSON.stringify(contents));
        await mkdir(dirname(file), { recursive: true });
        const tmp = `${file}.tmp`;
        await writeFile(tmp, encoded, { mode: 0o600 });
        await rename(tmp, file);
      } catch (error) {
        console.error('Could not save sessions:', error);
      }
    });
  }
}
