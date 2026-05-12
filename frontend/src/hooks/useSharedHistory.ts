import { useCallback, useEffect, useMemo, useState } from 'react';

export type HistorySource = 'chain' | 'local';

export interface ApprovalHistoryItem {
  digest: string;
  objectId?: string;
  title: string;
  student: string;
  recipient?: string;
  issueDate: string;
  time: string;
  source: HistorySource;
  imageUrl?: string;
  publicUrl?: string;
}

const STORAGE_KEY = 'approved_certificate_history';
const HISTORY_EVENT = 'certificate-history-updated';

const safeParseHistory = (value: string | null): ApprovalHistoryItem[] => {
  if (!value) return [];

  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];

    return parsed.map((item: any) => ({
      digest: String(item.digest || item.objectId || crypto.randomUUID()),
      objectId: item.objectId ? String(item.objectId) : undefined,
      title: String(item.title || 'Untitled'),
      student: String(item.student || 'N/A'),
      recipient: item.recipient ? String(item.recipient) : undefined,
      issueDate: String(item.issueDate || 'N/A'),
      time: String(item.time || new Date().toISOString()),
      source: item.source === 'chain' ? 'chain' : 'local',
      imageUrl: item.imageUrl ? String(item.imageUrl) : undefined,
      publicUrl: item.publicUrl ? String(item.publicUrl) : item.imageUrl ? String(item.imageUrl) : undefined,
    }));
  } catch {
    return [];
  }
};

export const historyStore = {
  read(): ApprovalHistoryItem[] {
    return safeParseHistory(localStorage.getItem(STORAGE_KEY));
  },
  write(items: ApprovalHistoryItem[]) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent(HISTORY_EVENT, { detail: items }));
  },
  eventName: HISTORY_EVENT,
};

export function useSharedHistory() {
  const [history, setHistory] = useState<ApprovalHistoryItem[]>(() => historyStore.read());

  const syncFromStorage = useCallback(() => {
    setHistory(historyStore.read());
  }, []);

  useEffect(() => {
    const onCustomUpdate = () => syncFromStorage();
    const onStorageUpdate = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) syncFromStorage();
    };

    window.addEventListener(historyStore.eventName, onCustomUpdate);
    window.addEventListener('storage', onStorageUpdate);
    return () => {
      window.removeEventListener(historyStore.eventName, onCustomUpdate);
      window.removeEventListener('storage', onStorageUpdate);
    };
  }, [syncFromStorage]);

  const setAndPersistHistory = useCallback((items: ApprovalHistoryItem[]) => {
    historyStore.write(items);
    setHistory(items);
  }, []);

  const appendHistory = useCallback((item: ApprovalHistoryItem) => {
    setAndPersistHistory([item, ...historyStore.read()]);
  }, [setAndPersistHistory]);

  return useMemo(() => ({
    history,
    setHistory: setAndPersistHistory,
    appendHistory,
    refresh: syncFromStorage,
  }), [appendHistory, history, setAndPersistHistory, syncFromStorage]);
}
