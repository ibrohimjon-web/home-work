import { lazy, Suspense } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { Layout } from '@/components/Layout'
import Dashboard from '@/pages/Dashboard'
import ComingSoon from '@/pages/ComingSoon'

const LessonPage = lazy(() => import('@/pages/LessonPage'))

const soon = (title: string, stage: number) => <ComingSoon title={title} stage={stage} />

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'lessons/:id', element: <LessonPage /> },
      { path: 'definitions/*', element: soon('Definitions', 2) },
      { path: 'destination/*', element: soon('Destination', 3) },
      { path: 'tests/*', element: soon('Testlar', 4) },
      { path: 'listening/*', element: soon('Listening', 5) },
      { path: 'reading/*', element: soon('Reading', 6) },
      { path: 'murphy/*', element: soon('Murphy', 7) },
      { path: 'presentation/*', element: soon('Presentation', 8) },
      { path: 'settings', element: soon('Sozlamalar va zaxira', 2) },
      { path: '*', element: soon('Sahifa topilmadi', 1) },
    ],
  },
])

export default function App() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Yuklanmoqda…</div>}>
      <RouterProvider router={router} />
    </Suspense>
  )
}
