/// <reference types="vite/client" />

declare module '*.module.css' {
  const classes: { [key: string]: string };
  export default classes;
}

/* Safari's prefixed full screen and home-screen flag, missing from lib.dom. */
interface Element {
  webkitRequestFullscreen?: () => void;
}

interface Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => void;
}

interface Navigator {
  standalone?: boolean;
}
