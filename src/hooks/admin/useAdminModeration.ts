import { useCallback, useState } from 'react';
import { useAnalyticsQuery } from '@/hooks/useAnalyticsQuery';
import {
  apiGetModerationStats,
  apiGetModerationQueue,
  apiMarkReportReviewed,
  apiApproveReport,
  apiRemoveReportTarget,
  apiHideReportedListing,
  type ModerationQuery,
} from '@/api/services/moderation/adminModeration';

export function useModerationStats() {
  return useAnalyticsQuery(() => apiGetModerationStats(), {}, ['reviews', 'messaging', 'messages']);
}

export function useModerationQueue(query: ModerationQuery) {
  return useAnalyticsQuery(apiGetModerationQueue, query, ['reviews', 'messaging', 'messages']);
}

export function useModerationActions() {
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const markReviewed = useCallback(async (id: string) => {
    setProcessingId(id);
    setError('');
    try {
      await apiMarkReportReviewed(id);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark report as reviewed.');
      return false;
    } finally {
      setProcessingId(null);
    }
  }, []);

  const approve = useCallback(async (id: string, note?: string) => {
    setProcessingId(id);
    setError('');
    try {
      await apiApproveReport(id, note);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve report.');
      return false;
    } finally {
      setProcessingId(null);
    }
  }, []);

  const remove = useCallback(async (id: string, note?: string) => {
    setProcessingId(id);
    setError('');
    try {
      await apiRemoveReportTarget(id, note);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove flagged item.');
      return false;
    } finally {
      setProcessingId(null);
    }
  }, []);

  const hideListing = useCallback(async (id: string, note?: string) => {
    setProcessingId(id);
    setError('');
    try {
      await apiHideReportedListing(id, note);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to hide the listing.');
      return false;
    } finally {
      setProcessingId(null);
    }
  }, []);

  return { markReviewed, approve, remove, hideListing, processingId, error };
}
