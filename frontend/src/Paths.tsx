import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';

import { DisplayPage } from './components/DisplayPage';
import { LinkPage } from './components/LinkPage';
import './main.css';
import NotFoundPage from '@components/NotFoundPage';

export type PathList = {
  path: string;
  element: ReactNode;
  children?: PathList[];
};

export const paths: PathList[] = [
  // The display itself; also the home-screen app's start page.
  { path: '/', element: <DisplayPage /> },
  // Opened on a phone to approve a display's code.
  { path: '/link', element: <LinkPage /> },
  { path: '/404', element: <NotFoundPage /> },
  { path: '*', element: <Navigate to="/404" /> },
];
