import { Link } from 'react-router';

import classes from './Page.module.css';

export default function NotFoundPage() {
  return (
    <div id="notFoundPage" className={`${classes.page} ${classes.center}`}>
      <h1 className={classes.title}>404!</h1>
      <p>Uh oh, looks like I lost you.</p>
      <p>
        If there should be a valid page here, please{' '}
        <Link to="https://owenmoogk.github.io/contact">let me know</Link>.
        <br />
        <br />
        Country roads... <Link to="/">take me home</Link>.
      </p>
    </div>
  );
}
