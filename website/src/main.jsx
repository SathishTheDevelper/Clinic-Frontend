import { createRoot, hydrateRoot } from 'react-dom/client';
import './index.css';
import { PAGES, pageOf } from './pages';

const url = pageOf(window.location.pathname); const { El, title } = PAGES[url]; const root = document.getElementById('root');
document.title = title;
// Some hosts answer an unknown address with the home page. Then the ready HTML is not this page, so draw it new.
if (root.dataset.page === url) hydrateRoot(root, <El />); else createRoot(root).render(<El />);
