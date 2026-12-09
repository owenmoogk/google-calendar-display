import { normalizePairCode } from '@gcal/shared';
import { useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { FcGoogle } from 'react-icons/fc';
import { Link, useSearchParams } from 'react-router-dom';

import { approvePairing, loginUrl } from '@api/auth';
import { errorMessage } from '@api/client';
import { ABOUT_URL, PRIVACY_URL } from '@global/config';
import { useSession } from '@global/session';

import classes from './Page.module.css';

/**
 * Opened on a phone (from the display's QR code or by hand) to link a
 * display to your Google account.
 */
export function LinkPage() {
  const [params] = useSearchParams();
  const { session, me, logout } = useSession();
  const [code, setCode] = useState(params.get('code') ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);

  const submit = async () => {
    setSaving(true);
    setError(undefined);
    try {
      await approvePairing(normalizePairCode(code));
      setDone(true);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  };

  let body;
  if (session.status === 'loading') {
    body = <span className={classes.spinner} aria-label="Loading" />;
  } else if (session.status === 'offline') {
    body = (
      <div className={`${classes.alert} ${classes.alertRed}`} role="alert">
        The calendar server can’t be reached right now. Try again in a minute.
      </div>
    );
  } else if (!me) {
    body = (
      <>
        <p>
          Sign in with the Google account whose calendars the display should
          show. You’ll come back here to confirm the code.
        </p>
        <a
          className={`${classes.button} ${classes.buttonDefault}`}
          href={loginUrl()}
        >
          <FcGoogle size="1.3em" className={classes.buttonIcon} />
          Sign in with Google
        </a>
      </>
    );
  } else if (done) {
    body = (
      <>
        <div className={`${classes.alert} ${classes.alertGreen}`} role="status">
          <span className={classes.alertTitle}>Display linked</span>
          It will show your calendars in a few seconds.
        </div>
        <button
          type="button"
          className={`${classes.button} ${classes.buttonDefault}`}
          onClick={() => setDone(false)}
        >
          Link another display
        </button>
      </>
    );
  } else {
    body = (
      <form
        className={classes.stack}
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <p>
          Enter the code shown on the display. It will show the calendars of{' '}
          <b>{me.email}</b>.
        </p>
        <div>
          <label className={classes.label} htmlFor="pair-code">
            Code
          </label>
          <input
            id="pair-code"
            className={`${classes.input} ${error ? classes.inputError : ''}`}
            placeholder="K7Q-4MD"
            value={code}
            onChange={(event) => setCode(event.currentTarget.value)}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={error ? true : undefined}
          />
          {error && <div className={classes.fieldError}>{error}</div>}
        </div>
        <button
          type="submit"
          className={classes.button}
          disabled={saving || normalizePairCode(code).length < 6}
        >
          {saving ? 'Linking…' : 'Link display'}
        </button>
        <p className={classes.muted}>
          Not you?{' '}
          <button
            type="button"
            className={classes.linkButton}
            onClick={() => void logout()}
          >
            Sign out
          </button>
        </p>
      </form>
    );
  }

  return (
    <div className={classes.page}>
      <Helmet>
        <title>Link a display · Calendar Display</title>
      </Helmet>
      <h1 className={classes.title}>Link a display</h1>
      <div className={classes.card}>{body}</div>
      <p className={`${classes.muted} ${classes.footer}`}>
        <Link to="/">Open the calendar on this device</Link> ·{' '}
        <a href={ABOUT_URL}>About</a> · <a href={PRIVACY_URL}>Privacy Policy</a>
      </p>
    </div>
  );
}
