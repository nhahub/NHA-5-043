import { useCallback, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { OwnerDataContext } from './OwnerDataContext.js';
import { useAuth } from '../Auth/AuthContext.js';
import useLoad from '../../Hooks/useLoad.js';
import { toOwnerStadium } from '../../api/mappers.js';
import * as api from '../../services/ownerService.js';

export function OwnerDataProvider({ children }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const isOwner = user?.role === 'owner';
  const isOwnerRoute = pathname === '/owner' || pathname.startsWith('/owner/');

  const load = useCallback(async () => {
    if (!isOwner) return null;
    const venues = await api.getMyStadiums();
    return { stadiums: venues.map(toOwnerStadium) };
  }, [isOwner]);
  const { data, error, reload } = useLoad(load);

  const actions = useMemo(
    () => ({
      refresh: reload,
      async setStadiumStatus(id, status) {
        if (status === 'paused') await api.pauseStadium(id);
        else await api.resumeStadium(id);
        reload();
      },
    }),
    [reload],
  );

  const value = useMemo(() => {
    if (!isOwner || !data) return null;
    return {
      owner: { name: user.name, firstName: user.name.split(' ')[0] },
      stadiums: data.stadiums,
      ...actions,
    };
  }, [isOwner, data, user, actions]);

  if (isOwner && isOwnerRoute && !value) {
    if (error) {
      return (
        <div className="p-10 text-[14px]">
          <p className="text-[#C0353F]">We couldn’t load your venues. {error.message}</p>
          <button type="button" onClick={reload} className="mt-3 font-bold text-[#2563EB] hover:underline">
            Try again
          </button>
        </div>
      );
    }
    return <p className="p-10 text-[14px] text-[#64748B]">Loading your venues…</p>;
  }
  return <OwnerDataContext.Provider value={value}>{children}</OwnerDataContext.Provider>;
}
