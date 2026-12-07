import { useKioskPage } from '@global/kiosk';
import { useSession } from '@global/session';
import { useSettings } from '@global/settings';

import { CalendarDisplay } from './CalendarDisplay';
import classes from './Display.module.css';
import { PairingScreen } from './PairingScreen';

/**
 * The wall display. Plain CSS throughout (no Mantine components), so it
 * renders on the iPad's old Safari.
 */
export function DisplayPage() {
  useKioskPage();
  const { session } = useSession();
  const [settings, update] = useSettings();

  let content;
  if (session.status === 'loading') {
    content = <div className={classes.center}>Loading…</div>;
  } else if (session.status === 'offline') {
    content = (
      <div className={classes.center}>
        Can’t reach the calendar server. Trying again shortly…
      </div>
    );
  } else if (session.status === 'anonymous') {
    content = <PairingScreen />;
  } else {
    content = <CalendarDisplay settings={settings} update={update} />;
  }

  return (
    <div
      className={`${classes.display} ${classes[settings.textSize]}`}
      data-theme={settings.theme}
    >
      {content}
    </div>
  );
}
