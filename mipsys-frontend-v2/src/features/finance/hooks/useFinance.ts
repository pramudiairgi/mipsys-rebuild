import { useState, useEffect, useCallback } from 'react';
import { financeApi } from '../api/finance-api';
import { Invoice, FinanceStats } from '../types';
import { toast } from 'react-hot-toast';

export const useInvoices = (search = '', status = '') => {
  const [data, setData] = useState<Invoice[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchAll = useCallback(async (silent = false) => {
    try {
      if (!silent) setIsLoading(true);
      const result = await financeApi.getAll(search, status);
      setData(Array.isArray(result) ? result : result.data || []);
    } catch (error) {
      if (!silent) toast.error('Gagal memuat data invoice');
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, [search, status]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    const handleRefresh = () => {
      if (document.visibilityState === 'visible') fetchAll(true);
    };
    window.addEventListener('focus', handleRefresh);
    document.addEventListener('visibilitychange', handleRefresh);
    return () => {
      window.removeEventListener('focus', handleRefresh);
      document.removeEventListener('visibilitychange', handleRefresh);
    };
  }, [fetchAll]);

  return { data, isLoading, refetch: fetchAll };
};

export const useFinanceStats = () => {
  const [stats, setStats] = useState<FinanceStats>({
    totalRevenue: 0,
    outstanding: 0,
    paidCount: 0,
    unpaidCount: 0,
    overdueCount: 0,
    totalInvoices: 0,
  });
  const [isLoading, setIsLoading] = useState(true);

  const fetchStats = useCallback(async (silent = false) => {
    try {
      if (!silent) setIsLoading(true);
      const result = await financeApi.getStats();
      setStats(result);
    } catch (error) {
      if (!silent) toast.error('Gagal memuat statistik finance');
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  useEffect(() => {
    const handleRefresh = () => {
      if (document.visibilityState === 'visible') fetchStats(true);
    };
    window.addEventListener('focus', handleRefresh);
    document.addEventListener('visibilitychange', handleRefresh);
    return () => {
      window.removeEventListener('focus', handleRefresh);
      document.removeEventListener('visibilitychange', handleRefresh);
    };
  }, [fetchStats]);

  return { stats, isLoading, refetch: fetchStats };
};
