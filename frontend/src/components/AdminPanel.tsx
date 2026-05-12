import { useEffect, useMemo, useRef, useState } from 'react';
import { useSignAndExecuteTransaction, useSuiClient, useCurrentAccount, useSuiClientQuery } from '@mysten/dapp-kit';
import { Transaction } from '@mysten/sui/transactions';
import { useOnChainModel } from '../hooks/useOnChainModel';
import { useSharedHistory } from '../hooks/useSharedHistory';
import type { ApprovalHistoryItem } from '../hooks/useSharedHistory';

const MODULE_NAME = 'contractsitc_onchain_resume';

const CARD = 'rounded-[12px] border border-white/[0.06] bg-[#1a1d29]';
const INPUT =
  'w-full rounded-[10px] border border-white/[0.08] bg-[#12141c] px-4 py-3.5 text-sm text-white outline-none transition-colors placeholder:text-slate-600 focus:border-[#00d1ff]/50 focus:ring-1 focus:ring-[#00d1ff]/30';

function formatListDate(iso: string | undefined) {
  if (!iso) return '';
  const d = String(iso).slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  return String(iso);
}

function CalendarIcon({ className }: { className?: string }) {
  return (
    <svg className={className} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 11h18" strokeLinecap="round" />
    </svg>
  );
}

function getFallbackAvatar(title: string, student: string) {
  const seed = `${title}-${student}`;
  const colors = [
    ['#00d1ff', '#9d50bb'],
    ['#22c55e', '#06b6d4'],
    ['#f59e0b', '#ef4444'],
    ['#8b5cf6', '#ec4899'],
  ];
  const index = Array.from(seed).reduce((acc, char) => acc + char.charCodeAt(0), 0) % colors.length;
  const initials = `${title?.[0] || ''}${student?.[0] || ''}`.trim().toUpperCase() || 'NF';
  return { colors: colors[index], initials };
}

export function AdminPanel({ displayName }: { displayName?: string }) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [formData, setFormData] = useState({
    student_id: '',
    full_name: '',
    cert_name: '',
    recipient: '',
    issue_date: new Date().toISOString().split('T')[0],
    expiry_mode: 'finite',
    expiry_date: '',
  });
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [status, setStatus] = useState('');
  const [statusType, setStatusType] = useState<'idle' | 'info' | 'success' | 'error'>('idle');
  const [result, setResult] = useState<{ digest: string; objectId?: string } | null>(null);
  const { history: approvalHistory, appendHistory } = useSharedHistory();
  const [showAllRecent, setShowAllRecent] = useState(false);
  const [recentDateFilter, setRecentDateFilter] = useState('');

  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const packageId = import.meta.env.VITE_PACKAGE_ID;
  const pinataJwt = import.meta.env.VITE_PINATA_JWT;
  const hasValidPinataJwt = !!pinataJwt && pinataJwt !== 'your_pinata_jwt_here';
  const hasValidPackageId = !!packageId && packageId !== '0xYOUR_PACKAGE_ID_HERE';

  const { approvals, jobs, refresh } = useOnChainModel(hasValidPackageId ? packageId : undefined);

  const chainHistory = useMemo<ApprovalHistoryItem[]>(
    () =>
      approvals.map((cert) => ({
        digest: cert.digest,
        objectId: cert.id,
        title: cert.title,
        student: cert.studentName,
        recipient: cert.recipient,
        issueDate: cert.issueDate,
        time: cert.time,
        source: 'chain',
        imageUrl: cert.imageUrl,
        publicUrl: cert.publicUrl || cert.imageUrl || (cert.id ? `https://suiscan.xyz/testnet/object/${cert.id}` : undefined),
      })),
    [approvals],
  );

  const mergedRecentHistory = useMemo(() => {
    return [...chainHistory, ...approvalHistory]
      .reduce<ApprovalHistoryItem[]>((acc, item) => {
        const exists = acc.some((current) => current.digest === item.digest || (item.objectId && current.objectId === item.objectId));
        if (!exists) {
          acc.push(item);
          return acc;
        }

        return acc.map((current) => {
          const sameDigest = current.digest === item.digest || (item.objectId && current.objectId === item.objectId);
          if (!sameDigest) return current;
          return {
            ...current,
            imageUrl: current.imageUrl || item.imageUrl,
            publicUrl: current.publicUrl || item.publicUrl || item.imageUrl,
            title: current.title || item.title,
            student: current.student || item.student,
            recipient: current.recipient || item.recipient,
            issueDate: current.issueDate || item.issueDate,
          };
        });
      }, [])
      .sort((a, b) => {
        const aTime = new Date(a.time).getTime();
        const bTime = new Date(b.time).getTime();
        return bTime - aTime;
      });
  }, [approvalHistory, chainHistory]);

  useEffect(() => {
    if (!mergedRecentHistory.length) return;

    const persisted = mergedRecentHistory.map((item) => ({
      ...item,
      source: item.source === 'chain' ? 'chain' : 'local',
      publicUrl: item.publicUrl || item.imageUrl,
    }));

    if (JSON.stringify(persisted) !== JSON.stringify(approvalHistory)) {
      localStorage.setItem('approved_certificate_history', JSON.stringify(persisted));
      window.dispatchEvent(new CustomEvent('certificate-history-updated', { detail: persisted }));
    }
  }, [approvalHistory, mergedRecentHistory]);

  const visibleHistory = mergedRecentHistory;

  const suiClient = useSuiClient();
  const account = useCurrentAccount();

  const stats = useMemo(() => {
    const minted = approvalHistory.length;
    const uniqueStudents = new Set(approvalHistory.map((item) => item.recipient || item.student)).size;
    return [
      { value: String(minted), label: 'NFT đã mint' },
      { value: String(uniqueStudents), label: 'Sinh viên' },
    ];
  }, [approvalHistory]);

  const { data: adminCaps } = useSuiClientQuery(
    'getOwnedObjects',
    {
      owner: account?.address as string,
      filter: hasValidPackageId ? { StructType: `${packageId}::${MODULE_NAME}::AdminCap` } : undefined,
    },
    {
      enabled: !!account?.address && hasValidPackageId,
    },
  );

  const adminCapId = adminCaps?.data?.[0]?.data?.objectId;

  const filteredRecentHistory = useMemo(() => {
    if (!recentDateFilter) return visibleHistory;
    return visibleHistory.filter((item) => formatListDate(item.issueDate) === recentDateFilter);
  }, [recentDateFilter, visibleHistory]);

  const recentList = showAllRecent ? filteredRecentHistory : filteredRecentHistory.slice(0, 3);

  const openExplorer = (item: ApprovalHistoryItem) => item.publicUrl || (item.objectId ? `https://suiscan.xyz/testnet/object/${item.objectId}` : undefined);

  const handleUpload = async () => {
    if (!file) return null;
    if (!hasValidPinataJwt) return null;

    const data = new FormData();
    data.append('file', file);

    const res = await fetch('https://api.pinata.cloud/pinning/pinFileToIPFS', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${pinataJwt}`,
      },
      body: data,
    });

    if (!res.ok) {
      const errorText = await res.text();
      throw new Error(`IPFS upload failed: ${res.status} ${errorText}`);
    }

    const json = await res.json();
    return `https://gateway.pinata.cloud/ipfs/${json.IpfsHash}`;
  };

  const pickFiles = (list: FileList | null) => {
    const next = list?.[0];
    if (next && next.type.startsWith('image/')) setFile(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResult(null);

    if (!file) {
      setStatusType('error');
      setStatus('Vui lòng chọn ảnh chứng chỉ');
      return;
    }

    if (!formData.student_id || !formData.full_name || !formData.cert_name || !formData.recipient) {
      setStatusType('error');
      setStatus('Vui lòng điền đầy đủ thông tin');
      return;
    }

    if (!hasValidPackageId) {
      setStatusType('error');
      setStatus('Thiếu hoặc sai VITE_PACKAGE_ID trong file .env.');
      return;
    }

    if (!account?.address) {
      setStatusType('error');
      setStatus('Vui lòng kết nối ví trước khi thực hiện giao dịch');
      return;
    }

    if (!adminCapId) {
      setStatusType('error');
      setStatus('Không tìm thấy AdminCap trong ví của bạn.');
      return;
    }

    try {
      setStatusType('info');
      setStatus('Đang tải ảnh lên IPFS...');
      const imageUrl = await handleUpload();

      if (!imageUrl) {
        throw new Error('Không thể tải ảnh lên IPFS. Kiểm tra VITE_PINATA_JWT.');
      }

      setStatus('Đang thực hiện giao dịch trên Sui...');
      const tx = new Transaction();

      tx.moveCall({
        target: `${packageId}::${MODULE_NAME}::mint_certificate`,
        arguments: [
          tx.object(adminCapId),
          tx.pure.string(formData.student_id),
          tx.pure.string(formData.full_name),
          tx.pure.string(formData.cert_name),
          tx.pure.string(formData.issue_date),
          tx.pure.string(imageUrl),
          tx.pure.address(formData.recipient),
        ],
      });

      signAndExecute(
        { transaction: tx },
        {
          onSuccess: async (res) => {
            const txData = await suiClient.waitForTransaction({
              digest: res.digest,
              options: { showEffects: true },
            });
            const objectId = txData.effects?.created?.[0]?.reference?.objectId;
            const historyItem = {
              digest: res.digest,
              objectId,
              title: formData.cert_name,
              student: formData.full_name,
              recipient: formData.recipient,
              issueDate: formData.issue_date,
              time: new Date().toLocaleString('vi-VN'),
              source: 'chain' as const,
              imageUrl,
              publicUrl: imageUrl,
            };
            setResult({ digest: res.digest, objectId });
            appendHistory(historyItem);
            setStatusType('success');
            setStatus('Mint chứng chỉ đã hoàn tất thành công.');
            refresh();
            window.dispatchEvent(new CustomEvent('app-toast', { detail: { message: 'Mint chứng chỉ thành công', type: 'success' } }));
          },
          onError: (err) => {
            console.error(err);
            setStatusType('error');
            setStatus(`Lỗi giao dịch: ${err.message}`);
          },
        },
      );
    } catch (error) {
      console.error(error);
      setStatusType('error');
      setStatus(error instanceof Error ? error.message : 'Có lỗi không xác định');
    }
  };

  const busy = status.includes('Đang');

  return (
    <div className="w-full animate-in fade-in slide-in-from-bottom-4 duration-500">
      <section className="mb-8 flex flex-col gap-8 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-xl shrink-0">
          <span className="inline-flex items-center rounded-full border border-[#00d1ff]/35 bg-[#00d1ff]/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[#00d1ff]">
            ADMIN PANEL
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-white md:text-4xl">Quản lý Chứng chỉ NFT</h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-400 md:text-base">
            Mint chứng chỉ Soulbound NFT cho sinh viên, lưu trữ trên IPFS và SUI Blockchain.
          </p>
        </div>

        <div className="grid w-full min-w-0 grid-cols-2 gap-3 sm:gap-4 lg:max-w-md lg:shrink-0">
          {stats.map((s) => (
            <div key={s.label} className={`${CARD} px-4 py-4 sm:px-5 sm:py-5`}>
              <div className="text-2xl font-bold tabular-nums text-[#00d1ff] sm:text-3xl">{s.value}</div>
              <div className="mt-1 text-xs text-slate-400 sm:text-sm">{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8">
        <div className={`${CARD} p-6 shadow-xl sm:p-8`}>
          <div className="mb-8 flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.06] pb-6">
            <h2 className="text-xl font-bold text-white sm:text-2xl">Mint Chứng chỉ NFT</h2>
            <span className="shrink-0 rounded-lg border border-[#00d1ff]/35 bg-[#00d1ff]/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-[#00d1ff]">
              AdminCap Required
            </span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-500">Họ và tên sinh viên</label>
                <input
                  type="text"
                  required
                  className={INPUT}
                  value={formData.full_name}
                  onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                  placeholder="Nguyễn Văn A"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-500">Mã sinh viên</label>
                <input
                  type="text"
                  required
                  className={INPUT}
                  value={formData.student_id}
                  onChange={(e) => setFormData({ ...formData, student_id: e.target.value })}
                  placeholder="SV2024001"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-500">Tên chứng chỉ</label>
              <input
                type="text"
                required
                className={INPUT}
                value={formData.cert_name}
                onChange={(e) => setFormData({ ...formData, cert_name: e.target.value })}
                placeholder="Blockchain Developer Certificate"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-500">Địa chỉ ví sinh viên (Student Wallet Address)</label>
              <input
                type="text"
                required
                className={`${INPUT} font-mono text-[13px]`}
                value={formData.recipient}
                onChange={(e) => setFormData({ ...formData, recipient: e.target.value })}
                placeholder="0x..."
              />
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-500">Ngày cấp</label>
                <div className="relative">
                  <input
                    type="date"
                    required
                    className={`${INPUT} pr-11 [color-scheme:dark]`}
                    value={formData.issue_date}
                    onChange={(e) => setFormData({ ...formData, issue_date: e.target.value })}
                  />
                  <CalendarIcon className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-500">Ngày hết hạn (tuỳ chọn)</label>
                <select
                  className={`${INPUT} [color-scheme:dark]`}
                  value={formData.expiry_mode}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      expiry_mode: e.target.value,
                      expiry_date: e.target.value === 'infinite' ? '' : formData.expiry_date,
                    })
                  }
                >
                  <option value="finite">Có ngày hết hạn</option>
                  <option value="infinite">Vô hạn</option>
                </select>
                {formData.expiry_mode !== 'infinite' ? (
                  <div className="relative mt-3">
                    <input
                      type="date"
                      className={`${INPUT} pr-11 [color-scheme:dark]`}
                      value={formData.expiry_date}
                      onChange={(e) => setFormData({ ...formData, expiry_date: e.target.value })}
                    />
                    <CalendarIcon className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" />
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-slate-400">Chứng chỉ sẽ không có thời hạn hết hạn.</p>
                )}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-500">Ảnh chứng chỉ</label>
              <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => pickFiles(e.target.files)} />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                onDragEnter={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  pickFiles(e.dataTransfer.files);
                }}
                className={`flex w-full flex-col items-center justify-center rounded-[10px] border border-dashed px-4 py-10 transition-colors ${
                  isDragging ? 'border-[#00d1ff]/60 bg-[#00d1ff]/5' : 'border-white/15 bg-[#12141c]/80 hover:border-white/25'
                }`}
              >
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" className="mb-3 text-slate-500" stroke="currentColor" strokeWidth="1.25">
                  <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
                  <path d="M14 2v6h6M12 18v-6M9 15l3 3 3-3" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <p className="text-sm text-slate-400">
                  Kéo thả hoặc{' '}
                  <span className="font-semibold text-[#00d1ff]">chọn file</span>
                </p>
                <p className="mt-1 text-xs text-slate-600">PNG, JPG, WEBP • Tối đa 10MB</p>
                {file && <p className="mt-3 truncate text-xs font-medium text-slate-300">{file.name}</p>}
              </button>
            </div>

            <button
              type="submit"
              disabled={busy || !adminCapId}
              className="flex w-full items-center justify-center gap-2 rounded-[10px] py-4 text-sm font-bold text-white shadow-lg transition-opacity disabled:cursor-not-allowed disabled:opacity-50 sm:text-base"
              style={{ background: 'linear-gradient(90deg, #00D2FF 0%, #9D50BB 100%)' }}
            >
              {busy ? (
                <>
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  <span>Đang xử lý...</span>
                </>
              ) : (
                <>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="opacity-95">
                    <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" strokeLinecap="round" />
                    <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" strokeLinecap="round" />
                  </svg>
                  <span>Mint NFT lên SUI Blockchain</span>
                </>
              )}
            </button>
          </form>

          {status && (
            <div
              className={`mt-6 flex items-center gap-3 rounded-[10px] border p-4 text-sm font-medium ${
                statusType === 'error'
                  ? 'border-red-500/25 bg-red-500/10 text-red-300'
                  : statusType === 'success'
                    ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                    : 'border-[#00d1ff]/25 bg-[#00d1ff]/10 text-[#00d1ff]'
              }`}
            >
              <div
                className={`h-2 w-2 shrink-0 rounded-full ${statusType === 'error' ? 'bg-red-400' : statusType === 'success' ? 'bg-emerald-400' : 'bg-[#00d1ff]'}`}
              />
              {status}
            </div>
          )}

          {result && (
            <div className="mt-6 space-y-4 rounded-[12px] border border-emerald-500/20 bg-emerald-500/10 p-6 animate-in fade-in zoom-in duration-500">
              <h3 className="flex items-center gap-2 text-lg font-bold text-emerald-400">Giao dịch thành công</h3>
              <div className="space-y-3 text-sm">
                <div>
                  <p className="mb-1 text-slate-400">Digest:</p>
                  <p className="truncate rounded-lg border border-white/[0.06] bg-[#12141c] p-3 font-mono text-slate-300 select-all">{result.digest}</p>
                </div>
                {result.objectId && (
                  <div>
                    <p className="mb-1 text-slate-400">NFT Object ID:</p>
                    <p className="truncate rounded-lg border border-emerald-500/20 bg-[#12141c] p-3 font-mono text-emerald-300 select-all">{result.objectId}</p>
                  </div>
                )}
              </div>
              <a
                href={`https://suiscan.xyz/testnet/tx/${result.digest}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-bold text-emerald-400 transition-colors hover:text-emerald-300 hover:underline"
              >
                Xem trên Sui Explorer <span aria-hidden>→</span>
              </a>
            </div>
          )}
        </div>

        <div className={`${CARD} flex flex-col p-6 shadow-xl sm:p-8`}>
          <div className="mb-6 flex flex-col gap-4 border-b border-white/[0.06] pb-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-bold text-white sm:text-2xl">NFT đã Mint gần đây</h2>
              {filteredRecentHistory.length > 3 && (
                <button
                  type="button"
                  onClick={() => setShowAllRecent((v) => !v)}
                  className="shrink-0 text-sm text-slate-500 transition-colors hover:text-slate-300"
                >
                  {showAllRecent ? 'Thu gọn' : 'Xem tất cả'}
                </button>
              )}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="w-full sm:max-w-[220px]">
                <label className="mb-1.5 block text-xs font-medium text-slate-500">Lọc theo ngày</label>
                <input
                  type="date"
                  className={`${INPUT} [color-scheme:dark]`}
                  value={recentDateFilter}
                  onChange={(e) => {
                    setRecentDateFilter(e.target.value);
                    setShowAllRecent(false);
                  }}
                />
              </div>
              {recentDateFilter && (
                <button
                  type="button"
                  onClick={() => setRecentDateFilter('')}
                  className="rounded-[10px] border border-white/10 px-4 py-3 text-sm text-slate-400 transition-colors hover:border-white/20 hover:text-slate-200"
                >
                  Xóa bộ lọc
                </button>
              )}
            </div>
          </div>

          <div className="flex min-h-[200px] flex-1 flex-col gap-3">
            {recentList.length === 0 ? (
              <div className="flex flex-1 items-center justify-center rounded-[10px] border border-dashed border-white/10 bg-[#12141c]/50 px-4 py-12 text-sm text-slate-500">
                {recentDateFilter ? 'Không có NFT nào khớp với ngày đã chọn.' : 'Chưa có NFT nào được mint gần đây.'}
              </div>
            ) : (
              recentList.map((item, index) => {
                const avatar = getFallbackAvatar(item.title, item.student);
                return (
                  <div
                    key={`${item.digest}-${index}`}
                    className="flex items-center gap-4 rounded-[10px] border border-white/[0.06] bg-[#14151c] p-3 sm:p-4"
                  >
                    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg ring-1 ring-white/10">
                      {item.imageUrl ? (
                        <img src={item.imageUrl} alt={item.title} className="h-full w-full object-cover" />
                      ) : (
                        <div
                          className="flex h-full w-full items-center justify-center text-xs font-bold text-white"
                          style={{ background: `linear-gradient(135deg, ${avatar.colors[0]}, ${avatar.colors[1]})` }}
                        >
                          {avatar.initials}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-white">{item.title}</p>
                      <p className="mt-0.5 truncate text-sm text-slate-500">
                        {item.student} • {formatListDate(item.issueDate)}
                      </p>
                    </div>
                    <a
                      href={`https://suiscan.xyz/testnet/object/${item.objectId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 rounded-lg border border-[#00d1ff]/35 bg-[#00d1ff]/5 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-[#00d1ff] transition-all hover:bg-[#00d1ff]/10 hover:shadow-[0_0_12px_rgba(0,209,255,0.2)]"
                    >
                      Xem trên Suiscan
                    </a>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
