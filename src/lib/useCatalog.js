import { useCallback, useEffect, useState } from 'react';
import { supabase, isConfigured } from './supabase.js';
import { todayISO } from './utils.js';

// Loads open batches + their packages, then keeps seat counts live via Realtime
// (needs batches in the supabase_realtime publication; see supabase/phase2_migration.sql)
// with a 60 s refetch as a safety net.
export function useCatalog() {
  const [state, setState] = useState({ batches: [], packages: [], loading: isConfigured, error: false });

  const load = useCallback(async (silent = false) => {
    if (!isConfigured) return;
    if (!silent) setState((s) => ({ ...s, loading: true, error: false }));
    // Past batches are rejected by the database, so don't offer them.
    const { data: batches, error: e1 } = await supabase
      .from('batches').select('*').gt('departure_date', todayISO()).order('departure_date');
    if (e1) return setState((s) => (silent ? s : { ...s, loading: false, error: true }));
    const ids = batches.map((b) => b.id);
    let packages = [];
    if (ids.length) {
      const { data, error: e2 } = await supabase.from('packages').select('*').in('batch_id', ids);
      if (e2) return setState((s) => (silent ? s : { ...s, loading: false, error: true }));
      packages = data;
    }
    setState({ batches, packages, loading: false, error: false });
  }, []);

  useEffect(() => {
    load();
    if (!isConfigured) return undefined;
    const channel = supabase
      .channel('batches-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'batches' }, () => load(true))
      .subscribe();
    const timer = setInterval(() => load(true), 60000);
    return () => {
      clearInterval(timer);
      supabase.removeChannel(channel);
    };
  }, [load]);

  return { ...state, reload: load };
}
