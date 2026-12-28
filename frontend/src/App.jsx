import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { SCOPE } from './lib/api';
import { Blank } from './ui/Logo';

// Each area loads only its own code: a patient opening a clinic website never downloads the staff panel.
const Site = lazy(() => import('./site/Site')); const Landing = lazy(() => import('./site/Landing')); const Panel = lazy(() => import('./pages/Panel'));

export default function App() {
  return <Suspense fallback={<Blank />}><Routes>
    {SCOPE === 'root' && <Route path="*" element={<Landing />} />}
    {SCOPE === 'platform' && <><Route path="/admin/*" element={<Panel />} /><Route path="*" element={<Navigate to="/admin" replace />} /></>}
    {SCOPE === 'clinic' && <><Route path="/admin/*" element={<Panel />} /><Route path="*" element={<Site />} /></>}
  </Routes></Suspense>;
}
