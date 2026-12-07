import { formatPairCode } from '@gcal/shared';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

import { loginUrl, pairingStatus, startPairing } from '@api/auth';
import { ABOUT_URL, PRIVACY_URL, appUrl } from '@global/config';
import { isStandalone } from '@global/kiosk';
import { useSession } from '@global/session';

import classes from './Display.module.css';

const POLL_EVERY = 3000;

type Shown = { pairId: string; code: string; expiresAt: number; qr: string };

/**
 * Signed out on the display: shows a code to approve from a phone. This is the
 * way in for the home-screen app on iOS, whose cookies are its own and where
 * Google's sign-in page would open outside the app.
 */
export function PairingScreen() {
  const { reload } = useSession();
  const [shown, setShown] = useState<Shown>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // Get a code (again whenever the last one expires or a request fails).
  useEffect(() => {
    let cancelled = false;
    let retry: number | undefined;
    startPairing()
      .then(async (start) => {
        const link = `${appUrl('link')}?code=${start.code}`;
        const qr = await QRCode.toDataURL(link, { margin: 1, width: 320 });
        if (cancelled) return;
        setShown({ ...start, qr });
        setFailed(false);
      })
      .catch(() => {
        if (cancelled) return;
        setFailed(true);
        retry = window.setTimeout(() => setAttempt((n) => n + 1), 15_000);
      });
    return () => {
      cancelled = true;
      window.clearTimeout(retry);
    };
  }, [attempt]);

  // Wait for someone to approve it.
  useEffect(() => {
    if (!shown) return;
    let cancelled = false;
    let timer: number | undefined;
    const poll = () => {
      timer = window.setTimeout(() => {
        pairingStatus(shown.pairId).then(
          (result) => {
            if (cancelled) return;
            if (result.status === 'approved') void reload();
            else if (result.status === 'expired') setAttempt((n) => n + 1);
            else poll();
          },
          () => {
            if (!cancelled) poll();
          }
        );
      }, POLL_EVERY);
    };
    poll();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [shown, reload]);

  const standalone = isStandalone();

  return (
    <div className={classes.pairing}>
      <h1 className={classes.pairingTitle}>Calendar display</h1>
      <div className={classes.pairingBody}>
        <div className={classes.pairingStep}>
          <p className={classes.pairingLead}>
            On your phone, scan this or go to <b>{appUrl('link')}</b> and enter
            the code:
          </p>
          {shown ? (
            <>
              <div className={classes.pairCode}>
                {formatPairCode(shown.code)}
              </div>
              <img
                className={classes.qr}
                src={shown.qr}
                alt="QR code that opens the link page with this code"
              />
            </>
          ) : (
            <div className={classes.pairCode}>
              {failed ? 'Can’t reach the server, retrying…' : '…'}
            </div>
          )}
        </div>
        <div className={classes.pairingStep}>
          <p className={classes.pairingLead}>Or sign in here:</p>
          <a className={classes.googleButton} href={loginUrl()}>
            Sign in with Google
          </a>
          {standalone && (
            <p className={classes.hint}>
              In a home-screen app, Google’s sign-in opens in Safari and won’t
              come back here, so use the code instead.
            </p>
          )}
        </div>
      </div>
      <div className={classes.pairingFooter}>
        <a href={ABOUT_URL}>About</a>
        <a href={PRIVACY_URL}>Privacy Policy</a>
      </div>
    </div>
  );
}
