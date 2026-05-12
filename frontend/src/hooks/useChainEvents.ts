import { useMemo } from 'react';
import { useSuiClientQuery } from '@mysten/dapp-kit';

export function useChainEvents(packageId?: string, moduleName?: string) {
  const jobCreatedType = packageId && moduleName ? `${packageId}::${moduleName}::JobCreatedEvent` : undefined;
  const jobAppliedType = packageId && moduleName ? `${packageId}::${moduleName}::JobAppliedEvent` : undefined;
  const jobCompletedType = packageId && moduleName ? `${packageId}::${moduleName}::JobCompletedEvent` : undefined;
  const certificateMintedType = packageId && moduleName ? `${packageId}::${moduleName}::CertificateMintedEvent` : undefined;

  const created = useSuiClientQuery(
    'queryEvents',
    { query: { MoveEventType: jobCreatedType || '' }, limit: 50, order: 'descending' },
    { enabled: !!jobCreatedType },
  );

  const applied = useSuiClientQuery(
    'queryEvents',
    { query: { MoveEventType: jobAppliedType || '' }, limit: 50, order: 'descending' },
    { enabled: !!jobAppliedType },
  );

  const completed = useSuiClientQuery(
    'queryEvents',
    { query: { MoveEventType: jobCompletedType || '' }, limit: 50, order: 'descending' },
    { enabled: !!jobCompletedType },
  );

  const minted = useSuiClientQuery(
    'queryEvents',
    { query: { MoveEventType: certificateMintedType || '' }, limit: 50, order: 'descending' },
    { enabled: !!certificateMintedType },
  );

  const data = useMemo(() => ({
    jobCreatedEvents: created.data?.data || [],
    jobAppliedEvents: applied.data?.data || [],
    jobCompletedEvents: completed.data?.data || [],
    certificateMintedEvents: minted.data?.data || [],
    loading: created.isLoading || applied.isLoading || completed.isLoading || minted.isLoading,
  }), [created.data, applied.data, completed.data, minted.data, created.isLoading, applied.isLoading, completed.isLoading, minted.isLoading]);

  return data;
}
