import { renderToString } from 'react-dom/server';
import { PAGES } from './pages';

export { PAGES };
export const render = (url) => { const { El } = PAGES[url]; return renderToString(<El />); };
