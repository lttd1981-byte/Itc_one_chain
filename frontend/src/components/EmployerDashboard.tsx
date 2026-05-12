import { useState, useMemo, useCallback } from 'react';
import { useSignAndExecuteTransaction, useSuiClient, useCurrentAccount } from '@mysten/dapp-kit';
import { Transaction } from '@mysten/sui/transactions';
import { ChatRoom } from './ChatRoom';
import { useOnChainModel } from '../hooks/useOnChainModel';
import { useSharedHistory } from '../hooks/useSharedHistory';

export function EmployerDashboard({ displayName }: { displayName?: string }) {
  const account = useCurrentAccount();
  const suiClient = useSuiClient();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [status, setStatus] = useState('');
  const [chatJob, setChatJob] = useState<any | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const packageId = import.meta.env.VITE_PACKAGE_ID;
  const { jobs, loading, refresh } = useOnChainModel(packageId);
  const { appendHistory } = useSharedHistory();

  // ── Derived data ──────────────────────────────────────────────────────

  const myJobs = useMemo(() => {
    if (!account?.address) return [];
    return jobs.filter(
      (job) =>
        job.employer &&
        String(job.employer).toLowerCase() === String(account.address).toLowerCase(),
    );
  }, [jobs, account?.address]);

  const activeJobs = useMemo(
    () => myJobs.filter((j) => j.status === 'OPEN' || j.status === 'IN_PROGRESS'),
    [myJobs],
  );

  const historyJobs = useMemo(
    () => myJobs.filter((j) => j.status === 'COMPLETED' || j.status === 'CANCELLED'),
    [myJobs],
  );

  // ── Handlers ──────────────────────────────────────────────────────────

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || isNaN(Number(amount))) return;

    setStatus('Đang khởi tạo giao dịch...');
    const tx = new Transaction();
    const amountInMist = Math.floor(Number(amount) * 1_000_000_000);

    // splitCoins accepts raw numbers
    const [rewardCoin] = tx.splitCoins(tx.gas, [amountInMist]);

    tx.moveCall({
      target: `${packageId}::job_manager::create_job`,
      arguments: [
        tx.pure('vector<u8>', Array.from(new TextEncoder().encode(title))),
        rewardCoin,
      ],
    });

    signAndExecute(
      { transaction: tx },
      {
        onSuccess: async (res) => {
          setStatus('Giao dịch thành công! Đang lấy ID công việc...');
          const txData = await suiClient.waitForTransaction({
            digest: res.digest,
            options: { showEffects: true },
          });

          const jobId = txData.effects?.created?.[0]?.reference?.objectId;
          if (jobId) {
            setStatus(`Đã tạo công việc thành công: ${jobId}`);
            appendHistory({
              digest: res.digest,
              objectId: jobId,
              title,
              student: account?.address || 'Employer',
              issueDate: new Date().toISOString().split('T')[0],
              time: new Date().toLocaleString('vi-VN'),
              source: 'local',
            });
            window.dispatchEvent(
              new CustomEvent('app-toast', {
                detail: { message: 'Job đã được tạo on-chain', type: 'success' },
              }),
            );
          }
          setTitle('');
          setAmount('');
        },
        onError: (err) => {
          console.error(err);
          setStatus(`Lỗi: ${err.message}`);
        },
      },
    );
  };

  const handleCancelJob = useCallback(
    (jobId: string) => {
      if (!confirm('Bạn có chắc muốn hủy công việc này và lấy lại SUI?')) return;

      setCancellingId(jobId);
      setStatus('Đang hủy công việc...');

      const tx = new Transaction();
      tx.moveCall({
        target: `${packageId}::job_manager::cancel_job`,
        arguments: [tx.object(jobId)],
      });

      signAndExecute(
        { transaction: tx },
        {
          onSuccess: async (res) => {
            await suiClient.waitForTransaction({ digest: res.digest });
            setStatus('Đã hủy công việc thành công! SUI đã được hoàn lại.');
            setCancellingId(null);
            window.dispatchEvent(
              new CustomEvent('app-toast', {
                detail: { message: 'Đã hủy Job & hoàn SUI', type: 'success' },
              }),
            );
            // Reload page to refresh job list
            setTimeout(() => window.location.reload(), 1500);
          },
          onError: (err) => {
            console.error(err);
            setStatus(`Lỗi hủy: ${err.message}`);
            setCancellingId(null);
          },
        },
      );
    },
    [packageId, signAndExecute, suiClient],
  );

  // ── Status badge helper ───────────────────────────────────────────────

  const statusBadge = (s: string) => {
    switch (s) {
      case 'OPEN':
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-500/20 text-blue-400 border border-blue-500/30">
            🟢 Đang mở
          </span>
        );
      case 'IN_PROGRESS':
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-400 border border-amber-500/30">
            ⏳ Đang xử lý
          </span>
        );
      case 'COMPLETED':
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
            ✅ Hoàn thành
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-red-500/20 text-red-400 border border-red-500/30">
            ❌ Đã hủy
          </span>
        );
      default:
        return null;
    }
  };

  // ── Render ─────────────────────────────────────────────────────────────

  if (chatJob) {
    return (
      <ChatRoom
        jobId={chatJob.objectId}
        role="employer"
        job={chatJob}
        onBack={() => {
          setChatJob(null);
          refresh();
        }}
        displayName={displayName}
      />
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-12">
      {/* ── Create Job Form ─────────────────────────────────────────── */}
      <section className="p-8 bg-slate-900/50 rounded-2xl border border-purple-500/30 backdrop-blur-xl shadow-2xl">
        <h2 className="text-3xl font-bold mb-6 text-purple-400 flex items-center gap-3">
          <span className="p-2 bg-purple-500/20 rounded-lg">💼</span>
          Đăng Tin Tuyển Dụng
        </h2>

        <form onSubmit={handleCreateJob} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-slate-400 mb-1">
                Tiêu đề công việc
              </label>
              <input
                type="text"
                required
                className="w-full bg-slate-800 border border-slate-700 rounded-lg p-3 focus:ring-2 focus:ring-purple-500 outline-none transition-all"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ví dụ: Smart Contract Developer"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-400 mb-1">
                Phần thưởng (SUI)
              </label>
              <input
                type="number"
                step="0.1"
                required
                className="w-full bg-slate-800 border border-slate-700 rounded-lg p-3 focus:ring-2 focus:ring-purple-500 outline-none transition-all"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.0"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white font-bold py-4 rounded-xl shadow-lg shadow-purple-600/20 transition-all disabled:opacity-50"
            disabled={status.includes('Đang')}
          >
            {status.includes('Đang')
              ? '⌛ Đang xử lý giao dịch...'
              : '🚀 Đăng Tin & Ký Quỹ SUI'}
          </button>
        </form>

        {status && (
          <div className="mt-4 p-3 bg-purple-500/10 border border-purple-500/20 rounded-lg text-sm text-purple-300 animate-pulse">
            {status}
          </div>
        )}
      </section>

      {/* ── Active Jobs ──────────────────────────────────────────────── */}
      <section className="space-y-6">
        <h3 className="text-2xl font-bold text-white flex items-center gap-3">
          📋 Công việc đang hoạt động
          {activeJobs.length > 0 && (
            <span className="text-sm font-normal text-slate-500">
              ({activeJobs.length} công việc)
            </span>
          )}
        </h3>

        <div className="grid grid-cols-1 gap-4">
          {loading ? (
            <div className="p-10 bg-slate-900/30 rounded-2xl border border-dashed border-slate-800 text-center">
              <div className="animate-spin inline-block w-6 h-6 border-2 border-purple-500 border-t-transparent rounded-full mb-3" />
              <p className="text-slate-500 italic">Đang tải dữ liệu từ on-chain...</p>
            </div>
          ) : activeJobs.length === 0 ? (
            <div className="p-10 bg-slate-900/30 rounded-2xl border border-dashed border-slate-800 text-center text-slate-500">
              Chưa có công việc nào đang hoạt động.
            </div>
          ) : (
            activeJobs.map((job: any, i: number) => (
              <div
                key={job.id || i}
                className="p-6 bg-slate-900/50 rounded-2xl border border-slate-800 hover:border-purple-500/50 transition-all group"
              >
                <div className="flex justify-between items-start">
                  {/* Left side — Job info */}
                  <div
                    className="flex-1 cursor-pointer"
                    onClick={() =>
                      setChatJob({
                        objectId: job.id,
                        content: {
                          fields: {
                            title: job.title,
                            reward: String(job.reward || 0),
                            status:
                              job.status === 'COMPLETED'
                                ? 2
                                : job.status === 'IN_PROGRESS'
                                  ? 1
                                  : 0,
                            employer: job.employer,
                          },
                        },
                      })
                    }
                  >
                    <h4 className="text-xl font-bold group-hover:text-purple-400 transition-colors">
                      {job.title}
                    </h4>
                    <p className="text-sm text-slate-500 font-mono mt-1">
                      ID: {String(job.id).slice(0, 10)}...{String(job.id).slice(-8)}
                    </p>
                    <div className="mt-3 flex gap-2">{statusBadge(job.status)}</div>
                  </div>

                  {/* Right side — Reward + Actions */}
                  <div className="text-right flex flex-col items-end gap-3">
                    <div>
                      <p className="text-xs text-slate-500 uppercase">Ký quỹ</p>
                      <p className="text-2xl font-bold text-purple-400">
                        {job.reward
                          ? (Number(job.reward) / 1_000_000_000).toFixed(2)
                          : '0'}{' '}
                        SUI
                      </p>
                    </div>

                    {/* Cancel button — only for OPEN jobs */}
                    {job.status === 'OPEN' && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCancelJob(job.id);
                        }}
                        disabled={cancellingId === job.id}
                        className="px-4 py-2 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 hover:border-red-500/50 text-red-400 text-xs font-bold rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {cancellingId === job.id ? '⌛ Đang hủy...' : '🗑️ Hủy & Lấy lại SUI'}
                      </button>
                    )}

                    {/* Chat link for IN_PROGRESS */}
                    {job.status === 'IN_PROGRESS' && (
                      <p className="text-xs text-purple-300 mt-1 font-medium group-hover:translate-x-1 transition-transform cursor-pointer"
                         onClick={() =>
                           setChatJob({
                             objectId: job.id,
                             content: {
                               fields: {
                                 title: job.title,
                                 reward: String(job.reward || 0),
                                 status: 1,
                                 employer: job.employer,
                               },
                             },
                           })
                         }
                      >
                        Vào Chat &rarr;
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* ── History Table ─────────────────────────────────────────────── */}
      <section className="space-y-6">
        <h3 className="text-2xl font-bold text-white flex items-center gap-3">
          🕒 Lịch sử công việc
          {historyJobs.length > 0 && (
            <span className="text-sm font-normal text-slate-500">
              ({historyJobs.length} mục)
            </span>
          )}
        </h3>

        {historyJobs.length === 0 ? (
          <div className="p-10 bg-slate-900/30 rounded-2xl border border-dashed border-slate-800 text-center text-slate-500">
            Chưa có lịch sử công việc nào (hoàn thành hoặc đã hủy).
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/50 backdrop-blur-xl">
            {/* Table Header */}
            <div className="grid grid-cols-12 gap-4 px-6 py-4 bg-slate-800/50 border-b border-slate-700/50 text-xs font-bold uppercase tracking-wider text-slate-400">
              <div className="col-span-5">Công việc</div>
              <div className="col-span-3 text-center">Phần thưởng</div>
              <div className="col-span-4 text-center">Trạng thái</div>
            </div>

            {/* Table Rows */}
            {historyJobs.map((job: any, i: number) => (
              <div
                key={job.id || i}
                className="grid grid-cols-12 gap-4 px-6 py-4 border-b border-slate-800/50 last:border-b-0 hover:bg-slate-800/30 transition-colors items-center"
              >
                {/* Title + ID */}
                <div className="col-span-5">
                  <p className="font-semibold text-white">{job.title}</p>
                  <p className="text-xs text-slate-500 font-mono mt-0.5">
                    {String(job.id).slice(0, 10)}...{String(job.id).slice(-6)}
                  </p>
                </div>

                {/* Reward */}
                <div className="col-span-3 text-center">
                  <span className="text-lg font-bold text-purple-400">
                    {job.reward
                      ? (Number(job.reward) / 1_000_000_000).toFixed(2)
                      : '0'}
                  </span>
                  <span className="text-xs text-slate-500 ml-1">SUI</span>
                </div>

                {/* Status Badge */}
                <div className="col-span-4 text-center">{statusBadge(job.status)}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
