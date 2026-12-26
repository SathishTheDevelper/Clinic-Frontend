import { configureStore, createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { useSelector } from 'react-redux';
import { api, refresh, setToken, whenSignedOut } from './api';

export const restore = createAsyncThunk('auth/restore', refresh);
export const login = createAsyncThunk('auth/login', async (b, { rejectWithValue }) => { try { const d = await api.post('/auth/login', b); setToken(d.accessToken); return d; } catch (e) { return rejectWithValue(e.message); } });
export const logout = createAsyncThunk('auth/logout', async () => { await api.post('/auth/logout').catch(() => {}); setToken(null); });
const keep = (s, { payload: { accessToken: _t, ...d } }) => { s.me = d; s.status = 'in'; }; const out = (s) => { s.me = null; s.status = 'out'; };
const auth = createSlice({ name: 'auth', initialState: { status: 'loading', me: null }, reducers: { signedOut: out }, extraReducers: (b) => b.addCase(restore.fulfilled, keep).addCase(restore.rejected, out).addCase(login.fulfilled, keep).addCase(logout.fulfilled, out) });
const ui = createSlice({ name: 'ui', initialState: { collapsed: false, menu: false }, reducers: { toggleSide: (s) => { s.collapsed = !s.collapsed; }, setMenu: (s, a) => { s.menu = a.payload; } } });
export const { toggleSide, setMenu } = ui.actions;
export const store = configureStore({ reducer: { auth: auth.reducer, ui: ui.reducer } });
whenSignedOut(() => store.dispatch(auth.actions.signedOut()));

export const useMe = () => useSelector((s) => s.auth.me);
/** can('a','b') = has any of these. "*" is the Super Admin. */
export function useCan() { const me = useMe(); return (...p) => { const l = me?.permissions || []; return l.includes('*') || p.some((x) => l.includes(x)); }; }
export function useFeature() { const me = useMe(); return (f) => !f || Boolean(me?.features?.includes(f)); }
