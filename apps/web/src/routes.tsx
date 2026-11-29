import { Outlet, ScrollRestoration, createBrowserRouter, useNavigation } from 'react-router';
import { PublicLayout } from './components/PublicLayout';
import { RouteError } from './components/RouteError';
import { LoadingState } from './components/States';
import { StudioLayout } from './components/StudioLayout';

/** A thin ink bar along the top while the next screen's code downloads. */
function RouteProgress() {
  const navigation = useNavigation();
  return navigation.state === 'loading' ? (
    <div className="route-progress" role="progressbar" aria-label="Loading page" />
  ) : null;
}

function Root() {
  return (
    <>
      <ScrollRestoration />
      <RouteProgress />
      <Outlet />
    </>
  );
}

export const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <RouteError />,
    HydrateFallback: () => <LoadingState />,
    children: [
      {
        element: <PublicLayout />,
        errorElement: <RouteError />,
        children: [
          { path: '/', lazy: () => import('./screens/Home').then((m) => ({ Component: m.Home })) },
          { path: '/pricing', lazy: () => import('./screens/Pricing').then((m) => ({ Component: m.Pricing })) },
          { path: '/events', lazy: () => import('./screens/Events').then((m) => ({ Component: m.Events })) },
          {
            path: '/e/:slug',
            lazy: () => import('./screens/EventGallery').then((m) => ({ Component: m.EventGallery })),
          },
          { path: '/o/:token', lazy: () => import('./screens/Order').then((m) => ({ Component: m.Order })) },
          { path: '/sign-in', lazy: () => import('./screens/Auth').then((m) => ({ Component: m.SignIn })) },
          { path: '/sign-up', lazy: () => import('./screens/Auth').then((m) => ({ Component: m.SignUp })) },
          {
            path: '/forgot-password',
            lazy: () => import('./screens/PasswordReset').then((m) => ({ Component: m.ForgotPassword })),
          },
          {
            path: '/reset-password',
            lazy: () => import('./screens/PasswordReset').then((m) => ({ Component: m.ResetPassword })),
          },
          { path: '/privacy', lazy: () => import('./screens/Legal').then((m) => ({ Component: m.Privacy })) },
          { path: '/terms', lazy: () => import('./screens/Legal').then((m) => ({ Component: m.Terms })) },
          { path: '*', lazy: () => import('./screens/NotFound').then((m) => ({ Component: m.NotFound })) },
        ],
      },
      {
        path: '/studio',
        element: <StudioLayout />,
        errorElement: <RouteError />,
        children: [
          {
            index: true,
            lazy: () => import('./screens/studio/StudioHome').then((m) => ({ Component: m.StudioHome })),
          },
          {
            path: 'e/:id',
            lazy: () => import('./screens/studio/EventWorkspace').then((m) => ({ Component: m.EventWorkspace })),
          },
          { path: '*', lazy: () => import('./screens/NotFound').then((m) => ({ Component: m.NotFound })) },
        ],
      },
    ],
  },
]);
