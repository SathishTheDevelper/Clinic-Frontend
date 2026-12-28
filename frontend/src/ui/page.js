import { createContext, useContext } from 'react';

/** The menu item that is open now: its icon and colour. Page tops and empty lists use it. */
export const PageContext = createContext({});
export const usePage = () => useContext(PageContext);
