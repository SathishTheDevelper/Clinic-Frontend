import { StyleProvider } from '@ant-design/cssinjs';
import { App as AntApp, ConfigProvider } from 'antd';
import { Suspense, lazy, useEffect } from 'react';
import { Provider, useDispatch, useSelector } from 'react-redux';
import { Route, Routes } from 'react-router-dom';
import { SCOPE } from '../lib/api';
import { restore, store, useMe } from '../lib/store';
import { theme } from '../theme';
import { Blank } from '../ui/Logo';
import { ForgotPassword, Login, PasswordPage, ResetPassword } from './auth';

const area = SCOPE === 'platform' ? import('./platform') : import('./clinic'); // starts now, while the login is being checked
const Area = lazy(() => area);
/** Staff area: restore the login, ask for a login, or ask for a first password. */
function Gate() {
  const d = useDispatch(); const status = useSelector((s) => s.auth.status); const me = useMe(); useEffect(() => { if (status === 'loading') d(restore()); }, [d, status]);
  if (status === 'loading') return <Blank />;
  if (!me) return <Routes><Route path="forgot-password" element={<ForgotPassword />} /><Route path="reset-password" element={<ResetPassword />} /><Route path="*" element={<Login />} /></Routes>;
  if (me.user.mustChangePassword) return <PasswordPage first />;
  return <Suspense fallback={<Blank />}><Area /></Suspense>;
}
export default function Panel() { return <Provider store={store}><StyleProvider layer><ConfigProvider theme={theme}><AntApp><Gate /></AntApp></ConfigProvider></StyleProvider></Provider>; }
