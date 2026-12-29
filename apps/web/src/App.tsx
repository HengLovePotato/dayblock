import { createBrowserRouter } from 'react-router';
import { Layout } from './components/Layout';
import { GuestOnly, RequireAuth } from './components/RouteGuards';
import { DayPage } from './pages/DayPage';
import { InsightsPage } from './pages/InsightsPage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { RegisterPage } from './pages/RegisterPage';
import { ReviewPage } from './pages/ReviewPage';
import { SettingsPage } from './pages/SettingsPage';
import { TaskDetailPage } from './pages/TaskDetailPage';
import { TasksPage } from './pages/TasksPage';

export const routes = [
  {
    element: <GuestOnly />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
    ],
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <Layout />,
        children: [
          { index: true, path: '/', element: <DayPage /> },
          { path: '/day/:date', element: <DayPage /> },
          { path: '/tasks', element: <TasksPage /> },
          { path: '/tasks/:id', element: <TaskDetailPage /> },
          { path: '/review', element: <ReviewPage /> },
          { path: '/review/:date', element: <ReviewPage /> },
          { path: '/insights', element: <InsightsPage /> },
          { path: '/settings', element: <SettingsPage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];

export const createRouter = () => createBrowserRouter(routes);
