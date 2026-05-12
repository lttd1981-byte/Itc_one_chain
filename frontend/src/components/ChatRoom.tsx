import { useState, useEffect, useRef } from 'react';
import { db } from '../firebase';
import { 
  collection, 
  onSnapshot, 
  addDoc, 
  query, 
  orderBy, 
  serverTimestamp 
} from 'firebase/firestore';
import { 
  useSignAndExecuteTransaction, 
  useCurrentAccount,
  useSuiClientQuery,
  useSuiClient
} from '@mysten/dapp-kit';
import { Transaction } from '@mysten/sui/transactions';

interface ChatRoomProps {
  jobId: string;
  role: 'student' | 'employer';
  job: any;
  onBack: () => void;
  certs?: any[]; // Only for students
  displayName?: string;
}

export function ChatRoom({ jobId, role, job, onBack, certs = [], displayName }: ChatRoomProps) {
  const account = useCurrentAccount();
  const suiClient = useSuiClient();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  
  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [status, setStatus] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // 1. Fetch Latest Job Data (to prevent stale status)
  const { data: latestJobData, refetch: refetchJob } = useSuiClientQuery('getObject', {
    id: jobId,
    options: { showContent: true }
  });
  
  const rawJob = latestJobData?.data || job;
  // Ensure we get the numeric status correctly
  const currentStatus = typeof (rawJob as any)?.content?.fields?.status !== 'undefined' 
    ? Number((rawJob as any).content.fields.status)
    : Number(job.content?.fields?.status ?? 0);

  // 2. Fetch Candidate Certificate Info if In Progress (for Employer)
  const candidateCertId = (rawJob as any)?.content?.fields?.certificate_id;
  const { data: candidateCert } = useSuiClientQuery('getObject', {
    id: candidateCertId,
    options: { showContent: true }
  }, {
    enabled: role === 'employer' && !!candidateCertId
  });

  // 2. Realtime Chat via Firestore
  useEffect(() => {
    const q = query(
      collection(db, 'chats', jobId, 'messages'),
      orderBy('timestamp', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgs = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setMessages(msgs);
      setTimeout(() => scrollRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
    });

    return () => unsubscribe();
  }, [jobId]);

  const sendMessage = async (e?: React.FormEvent, customText?: string) => {
    if (e) e.preventDefault();
    const textToSend = customText || newMessage;
    if (!textToSend.trim() || !account) return;

    await addDoc(collection(db, 'chats', jobId, 'messages'), {
      sender: account.address,
      name: displayName || (role === 'student' ? 'Sinh viên' : 'Nhà tuyển dụng'),
      role: role,
      text: textToSend,
      timestamp: serverTimestamp()
    });
    if (!customText) setNewMessage('');
  };

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    await refetchJob();
    setTimeout(() => setIsRefreshing(false), 1000);
  };

  // 3. Student: Apply for Job
  const handleApply = async (certId: string) => {
    setStatus('Đang gửi hồ sơ ứng tuyển (Vui lòng chờ Blockchain xác nhận)...');
    const tx = new Transaction();
    tx.moveCall({
      target: `${import.meta.env.VITE_PACKAGE_ID}::job_manager::apply_for_job`,
      arguments: [
        tx.object(jobId),
        tx.object(certId)
      ]
    });

    signAndExecute({ transaction: tx }, {
      onSuccess: async (res) => {
        setStatus('Đang đợi Blockchain xác nhận giao dịch...');
        await suiClient.waitForTransaction({ digest: res.digest });
        setStatus('Ứng tuyển thành công! Đang thông báo cho doanh nghiệp...');
        await sendMessage(undefined, `📢 HỆ THỐNG: Sinh viên ${displayName} đã gửi hồ sơ ứng tuyển và đính kèm chứng chỉ chuyên môn.`);
        refetchJob();
        window.dispatchEvent(new CustomEvent('app-toast', { detail: { message: 'Đã gửi hồ sơ ứng tuyển thành công', type: 'success' } }));
      },
      onError: (err) => setStatus(`Lỗi: ${err.message}`)
    });
  };

  // 4. Employer: Confirm Completion
  const handleComplete = async () => {
    setStatus('Đang xác nhận hoàn thành và giải ngân...');
    const tx = new Transaction();
    tx.moveCall({
      target: `${import.meta.env.VITE_PACKAGE_ID}::job_manager::complete_job`,
      arguments: [tx.object(jobId)]
    });

    signAndExecute({ transaction: tx }, {
      onSuccess: async (res) => {
        setStatus('Đang đợi giải ngân on-chain...');
        await suiClient.waitForTransaction({ digest: res.digest });
        setStatus('Công việc đã hoàn thành. Tiền thưởng đã được chuyển!');
        await sendMessage(undefined, `📢 HỆ THỐNG: Nhà tuyển dụng đã xác nhận hoàn thành công việc. Phần thưởng đã được chuyển vào ví của sinh viên.`);
        refetchJob();
      },
      onError: (err) => setStatus(`Lỗi: ${err.message}`)
    });
  };

  return (
    <div className="flex flex-col h-[700px] bg-[#0d1117] rounded-3xl border border-white/10 overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-300">
      {/* Header */}
      <div className="p-6 bg-slate-800/40 border-b border-white/5 flex justify-between items-center backdrop-blur-md">
        <div className="flex items-center gap-4">
          <button 
            onClick={onBack} 
            className="p-2 bg-slate-800 hover:bg-slate-700 rounded-full text-slate-400 hover:text-white transition-all shadow-lg"
            title="Quay lại"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
          </button>
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">{job.content?.fields?.title || job.title}</h2>
            <div className="flex items-center gap-2 mt-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <p className="text-xs text-slate-400 font-medium">Phòng thảo luận trực tiếp</p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <button 
            onClick={handleManualRefresh}
            className={`p-2 rounded-xl border border-white/10 bg-white/5 text-slate-300 hover:text-white hover:bg-white/10 transition-all ${isRefreshing ? 'animate-spin opacity-50' : ''}`}
            title="Làm mới dữ liệu từ Blockchain"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>
          <div className="text-right hidden sm:block">
            <p className="text-[10px] text-slate-500 uppercase font-black tracking-widest mb-1">Trạng thái Job</p>
            <span className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-tighter ${
              currentStatus === 0 ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 
              currentStatus === 1 ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20' : 
              'bg-slate-800 text-slate-400 border border-white/5'
            }`}>
              {currentStatus === 0 ? 'Đang mở' : currentStatus === 1 ? 'Đang thực hiện' : 'Hoàn thành'}
            </span>
          </div>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Chat Area */}
        <div className="flex-1 flex flex-col bg-[#0a0c10]">
          <div className="flex-1 overflow-y-auto p-6 space-y-6 scrollbar-hide">
            {messages.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full text-center p-8 opacity-40">
                <div className="w-16 h-16 bg-slate-800 rounded-full flex items-center justify-center mb-4">
                  <svg className="w-8 h-8 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                  </svg>
                </div>
                <p className="text-sm">Bắt đầu cuộc hội thoại để trao đổi về công việc.</p>
              </div>
            )}
            
            {messages.map((msg, i) => {
              const isMe = msg.sender === account?.address;
              const isSystem = msg.text.includes('📢 HỆ THỐNG:');
              
              if (isSystem) {
                return (
                  <div key={i} className="flex justify-center my-4">
                    <div className="bg-blue-500/5 border border-blue-500/10 rounded-full px-6 py-1.5">
                      <p className="text-[11px] text-blue-400 font-medium italic">{msg.text}</p>
                    </div>
                  </div>
                );
              }

              return (
                <div key={i} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                  <div className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} max-w-[80%]`}>
                    <span className="text-[10px] font-bold text-slate-500 mb-1.5 px-1">
                      {msg.name || (msg.role === 'student' ? 'Sinh viên' : 'Nhà tuyển dụng')}
                    </span>
                    <div className={`p-4 rounded-2xl shadow-sm ${
                      isMe 
                        ? 'bg-gradient-to-br from-blue-600 to-blue-700 text-white rounded-tr-none' 
                        : 'bg-[#1c2128] text-slate-200 border border-white/5 rounded-tl-none'
                    }`}>
                      <p className="text-sm leading-relaxed">{msg.text}</p>
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={scrollRef} />
          </div>

          <div className="p-4 bg-slate-900/50 border-t border-white/5">
            <form onSubmit={sendMessage} className="relative flex items-center gap-2">
              <input
                type="text"
                value={newMessage}
                onChange={e => setNewMessage(e.target.value)}
                placeholder={currentStatus === 2 ? "Cuộc hội thoại đã kết thúc" : "Nhập tin nhắn..."}
                disabled={currentStatus === 2}
                className="flex-1 bg-[#161b22] border border-white/10 rounded-2xl px-5 py-3.5 outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all placeholder:text-slate-600"
              />
              <button 
                type="submit" 
                disabled={currentStatus === 2 || !newMessage.trim()}
                className="p-3.5 bg-blue-600 rounded-xl hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-600 transition-all shadow-lg"
              >
                <svg className="w-5 h-5 rotate-90" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M10.894 2.553a1 1 0 00-1.788 0l-7 14a1 1 0 001.169 1.409l5-1.429A1 1 0 009 15.571V11a1 1 0 112 0v4.571a1 1 0 00.725.962l5 1.428a1 1 0 001.17-1.408l-7-14z" />
                </svg>
              </button>
            </form>
          </div>
        </div>

        {/* Sidebar / Logic Area */}
        <div className="w-80 bg-[#0d1117] border-l border-white/5 p-6 space-y-8 overflow-y-auto hidden lg:block">
          {/* Status Message */}
          {status && (
            <div className="p-4 bg-blue-500/10 border border-blue-500/20 rounded-2xl">
              <div className="flex items-center gap-2 mb-1">
                <div className="h-1.5 w-1.5 bg-blue-400 rounded-full animate-ping"></div>
                <p className="text-[10px] font-bold text-blue-400 uppercase tracking-widest">Tiến trình</p>
              </div>
              <p className="text-xs text-blue-300 leading-tight">{status}</p>
            </div>
          )}

          {/* Student Logic */}
          {role === 'student' && currentStatus === 0 && (
            <div className="space-y-4 animate-in slide-in-from-right-4 duration-300">
              <div className="p-4 bg-emerald-500/5 rounded-2xl border border-emerald-500/10">
                <h3 className="font-bold text-emerald-400 text-sm mb-1">Gửi hồ sơ ngay</h3>
                <p className="text-[10px] text-slate-500">Chọn chứng chỉ phù hợp nhất để thuyết phục nhà tuyển dụng.</p>
              </div>
              <div className="space-y-2">
                {certs.length === 0 ? (
                  <p className="text-[11px] text-slate-500 italic p-4 bg-slate-800/50 rounded-xl border border-dashed border-slate-700">Bạn chưa có chứng chỉ nào để ứng tuyển.</p>
                ) : certs.map((cert, i) => (
                  <button
                    key={i}
                    onClick={() => handleApply(cert.data.objectId)}
                    className="w-full p-4 bg-[#161b22] hover:bg-[#1c2128] border border-white/5 rounded-2xl text-left transition-all hover:scale-[1.02] active:scale-95 group shadow-sm"
                  >
                    <p className="font-bold text-xs text-white group-hover:text-emerald-400 transition-colors">{(cert.data as any).content.fields.certificate_name}</p>
                    <p className="text-[10px] text-slate-600 mt-1 font-mono">{cert.data.objectId.slice(0, 16)}...</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Employer Logic */}
          {role === 'employer' && currentStatus === 1 && (
            <div className="space-y-6 animate-in slide-in-from-right-4 duration-300">
              <div className="p-4 bg-purple-500/5 rounded-2xl border border-purple-500/10">
                <h3 className="font-bold text-purple-400 text-sm mb-1">Xác thực ứng viên</h3>
                <p className="text-[10px] text-slate-500">Kiểm tra thông tin on-chain trước khi giải ngân.</p>
              </div>
              {candidateCert && (
                <div className="p-4 bg-[#161b22] rounded-2xl border border-white/5 space-y-4 shadow-xl">
                  <div className="aspect-video rounded-xl overflow-hidden bg-slate-800 ring-1 ring-white/5">
                    <img 
                      src={(candidateCert.data as any)?.content?.fields?.image_url} 
                      className="w-full h-full object-cover" 
                      alt="Cert"
                    />
                  </div>
                  <div className="flex justify-between items-start">
                    <div className="min-w-0">
                      <p className="text-[9px] text-slate-500 uppercase font-black tracking-widest mb-0.5">Sinh viên</p>
                      <p className="font-bold text-white text-sm truncate">{(candidateCert.data as any)?.content?.fields?.full_name}</p>
                    </div>
                    <a 
                      href={`https://suiscan.xyz/testnet/object/${candidateCertId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 bg-slate-800 hover:bg-slate-700 rounded-xl text-slate-400 hover:text-purple-400 transition-all shadow-lg border border-white/5"
                      title="Xác thực trên Blockchain"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                      </svg>
                    </a>
                  </div>
                  <div>
                    <p className="text-[9px] text-slate-500 uppercase font-black tracking-widest mb-0.5">Mã số sinh viên</p>
                    <p className="font-bold text-white text-sm">{(candidateCert.data as any)?.content?.fields?.student_id}</p>
                  </div>
                </div>
              )}
              
              <button 
                onClick={handleComplete}
                className="w-full py-4 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-black text-sm rounded-2xl shadow-xl shadow-purple-900/20 transition-all hover:scale-[1.02] active:scale-95"
              >
                ✅ XÁC NHẬN HOÀN THÀNH
              </button>
            </div>
          )}

          {/* Job Details Sidebar */}
          <div className="pt-6 border-t border-white/5 space-y-4">
             <div className="space-y-1">
                <p className="text-[9px] text-slate-500 uppercase font-black tracking-widest">Giá trị Job</p>
                <div className="flex items-baseline gap-1">
                   <p className="text-2xl font-black text-blue-400">
                      {(parseInt(job.content?.fields?.reward || job.reward) / 1_000_000_000).toFixed(2)}
                   </p>
                   <p className="text-xs font-bold text-slate-500">SUI</p>
                </div>
             </div>
             
             <div className="p-4 bg-slate-800/20 rounded-2xl border border-white/5">
                <p className="text-[9px] text-slate-500 uppercase font-black tracking-widest mb-2">Thông tin thanh toán</p>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                   Tiền thưởng được ký quỹ an toàn bởi Smart Contract. Giải ngân sẽ diễn ra ngay khi doanh nghiệp xác nhận.
                </p>
             </div>
          </div>
        </div>
      </div>
    </div>
  );
}

