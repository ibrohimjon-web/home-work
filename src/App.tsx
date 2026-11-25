import { lazy, Suspense } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { Layout } from '@/components/Layout'
import Dashboard from '@/pages/Dashboard'
import ComingSoon from '@/pages/ComingSoon'

const LessonPage = lazy(() => import('@/pages/LessonPage'))
const DefinitionsHome = lazy(() => import('@/pages/definitions/DefinitionsHome'))
const DefinitionsAdd = lazy(() => import('@/pages/definitions/DefinitionsAdd'))
const DefinitionsLesson = lazy(() => import('@/pages/definitions/DefinitionsLesson'))
const Settings = lazy(() => import('@/pages/Settings'))
const DestinationHome = lazy(() => import('@/pages/destination/DestinationHome'))
const DestinationUnit = lazy(() => import('@/pages/destination/DestinationUnit'))
const FilesPage = lazy(() => import('@/pages/FilesPage'))
const TestsHome = lazy(() => import('@/pages/tests/TestsHome'))
const ListeningHome = lazy(() => import('@/pages/listening/ListeningHome'))
const ListeningPlayer = lazy(() => import('@/pages/listening/ListeningPlayer'))
const ReadingHome = lazy(() => import('@/pages/reading/ReadingHome'))
const ReadingPassage = lazy(() => import('@/pages/reading/ReadingPassage'))
const MurphyHome = lazy(() => import('@/pages/murphy/MurphyHome'))
const MurphyUnitPage = lazy(() => import('@/pages/murphy/MurphyUnitPage'))
const PresentationHome = lazy(() => import('@/pages/presentation/PresentationHome'))
const PresentationEditor = lazy(() => import('@/pages/presentation/PresentationEditor'))

const soon = (title: string, stage: number) => <ComingSoon title={title} stage={stage} />

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'lessons/:id', element: <LessonPage /> },
      { path: 'definitions', element: <DefinitionsHome /> },
      { path: 'definitions/add', element: <DefinitionsAdd /> },
      { path: 'definitions/lesson/:n', element: <DefinitionsLesson /> },
      { path: 'destination', element: <DestinationHome /> },
      { path: 'destination/unit/:u', element: <DestinationUnit /> },
      { path: 'files', element: <FilesPage /> },
      { path: 'tests', element: <TestsHome /> },
      { path: 'listening', element: <ListeningHome /> },
      { path: 'listening/:id', element: <ListeningPlayer /> },
      { path: 'reading', element: <ReadingHome /> },
      { path: 'reading/:lesson/:index', element: <ReadingPassage /> },
      { path: 'murphy', element: <MurphyHome /> },
      { path: 'murphy/unit/:n', element: <MurphyUnitPage /> },
      { path: 'presentation', element: <PresentationHome /> },
      { path: 'presentation/:id', element: <PresentationEditor /> },
      { path: 'settings', element: <Settings /> },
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
