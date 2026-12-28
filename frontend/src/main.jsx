import { Component, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { CLINIC_SLUG, PATH_CLINICS, SCOPE } from './lib/api';
import './index.css';

class Guard extends Component {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  render() { return this.state.bad ? <div className="grid min-h-dvh place-items-center p-6 text-center"><div><h1 className="text-xl font-bold text-navy">This page stopped working</h1><p className="mt-1 text-muted">Your saved data is safe.</p><button type="button" className="mt-4 rounded-lg bg-navy px-5 py-2.5 font-semibold text-white" onClick={() => window.location.reload()}>Open again</button></div></div> : this.props.children; }
}
createRoot(document.getElementById('root')).render(<StrictMode><Guard><BrowserRouter basename={PATH_CLINICS && SCOPE === 'clinic' && CLINIC_SLUG ? `/${CLINIC_SLUG}` : undefined}><App /></BrowserRouter></Guard></StrictMode>);
