import { useMemo, useState } from 'react';
import { ChatRoom } from './ChatRoom';
import { useOnChainModel } from '../hooks/useOnChainModel';
import { useSharedHistory } from '../hooks/useSharedHistory';
import { decodeSuiString } from '../utils/sui-utils';

interface StudentPortalProps {
  certs: any[];
  accountAddress: string;
  displayName?: string;
}

export function StudentPortal({ certs, accountAddress, displayName }: StudentPortalProps) {
  const packageId = import.meta.env.VITE_PACKAGE_ID;
  const { jobs, certificates: chainCertificates, loading } = useOnChainModel(packageId);
  const { history } = useSharedHistory();
  const [activeTab, setActiveTab] = useState<'certs' | 'jobs' | 'history'>('certs');
  const [selectedCert, setSelectedCert] = useState<any | null>(null);
  const [chatJob, setChatJob] = useState<any | null>(null);
  const [jobSearch, setJobSearch] = useState('');
  const [statusFilter] = useState('');

  const certificates = useMemo(() => {
    // 1. First, process certificates owned by the wallet (Objects)
    // These are the most complete data sources (contain image_url)
    const ownedCerts = certs.map((cert: any) => ({
      id: cert.data?.objectId,
      digest: cert.data?.objectId || decodeSuiString(cert.data?.content?.fields?.student_id) || crypto.randomUUID(),
      title: decodeSuiString(cert.data?.content?.fields?.certificate_name) || 'ITC Certificate',
      studentId: decodeSuiString(cert.data?.content?.fields?.student_id) || 'N/A',
      studentName: decodeSuiString(cert.data?.content?.fields?.full_name) || 'N/A',
      issueDate: decodeSuiString(cert.data?.content?.fields?.issue_date) || 'N/A',
      recipient: cert.data?.content?.fields?.recipient,
      imageUrl: decodeSuiString(cert.data?.content?.fields?.image_url),
      time: 'On-chain Object',
    }));

    if (ownedCerts.length > 0) return ownedCerts;

    // 2. Fallback to chain events (History)
    if (chainCertificates.length > 0) return chainCertificates;
    return [];
  }, [certs, chainCertificates, history]);

  const filteredJobs = useMemo(() => {
    return jobs.filter((job: any) => {
      const matchesSearch = !jobSearch || job.title.toLowerCase().includes(jobSearch.toLowerCase());
      const matchesStatus = !statusFilter || job.status === statusFilter;
      return job.status === 'OPEN' && matchesSearch && matchesStatus;
    });
  }, [jobs, jobSearch, statusFilter]);

  const appliedJobs = useMemo(() => {
    if (!accountAddress) return [];
    return jobs.filter(j => 
      j.status === 'IN_PROGRESS' && 
      j.student && 
      j.student.toLowerCase() === accountAddress.toLowerCase()
    );
  }, [jobs, accountAddress]);

  const myCompletedJobs = useMemo(() => {
    if (!accountAddress) return [];
    return jobs.filter(j => 
      j.status === 'COMPLETED' && 
      j.student && 
      j.student.toLowerCase() === accountAddress.toLowerCase()
    );
  }, [jobs, accountAddress]);

  if (chatJob) {
    return (
      <ChatRoom 
        jobId={chatJob.objectId}
        role="student"
        job={chatJob}
        onBack={() => setChatJob(null)}
        certs={certs}
        displayName={displayName}
      />
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto space-y-8">
      {/* Tabs Header */}
      <div className="flex gap-4 p-1 bg-slate-900/50 rounded-xl border border-slate-800 w-fit">
        <button
          onClick={() => setActiveTab('certs')}
          className={`px-6 py-2 rounded-lg font-semibold transition-all ${
            activeTab === 'certs' ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/20' : 'text-slate-400 hover:text-white'
          }`}
        >
          📜 Chứng chỉ của tôi
        </button>
        <button
          onClick={() => setActiveTab('jobs')}
          className={`flex items-center gap-2 px-6 py-2 rounded-lg font-semibold transition-all ${
            activeTab === 'jobs' 
              ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20' 
              : 'text-slate-400 hover:text-white'
          }`}
        >
          💼 Cơ hội việc làm
        </button>
        <button
          onClick={() => setActiveTab('history')}
          className={`flex items-center gap-2 px-6 py-2 rounded-lg font-semibold transition-all ${
            activeTab === 'history' 
              ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' 
              : 'text-slate-400 hover:text-white'
          }`}
        >
          ⌛ Việc đã làm
        </button>
      </div>

      {/* Tab Content: Certificates */}
      {activeTab === 'certs' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-in fade-in slide-in-from-bottom-4">
          {certificates.length === 0 ? (
            <div className="col-span-full text-center py-20 bg-slate-900/30 rounded-2xl border border-dashed border-slate-800 text-slate-500">
              Chưa có chứng chỉ nào trên blockchain.
            </div>
          ) : certificates.map((cert, i) => (
            <div 
              key={cert.digest || i} 
              onClick={() => setSelectedCert({ data: { content: { fields: { certificate_name: cert.title, issue_date: cert.issueDate, image_url: cert.imageUrl, full_name: cert.studentName, student_id: cert.studentId } }, objectId: cert.id } })}
              className="group overflow-hidden bg-slate-900/50 rounded-2xl border border-slate-800 hover:border-emerald-500/50 transition-all cursor-pointer hover:shadow-xl hover:shadow-emerald-500/5"
            >
              <div className="aspect-video w-full bg-slate-800 relative overflow-hidden border-b border-slate-800">
                {cert.imageUrl ? (
                  <img 
                    src={cert.imageUrl} 
                    alt={cert.title}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-slate-600">
                    <svg className="w-12 h-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  </div>
                )}
                <div className="absolute top-3 right-3">
                   <span className="bg-emerald-500/90 text-white text-[10px] font-black px-2 py-1 rounded-md uppercase tracking-wider backdrop-blur-sm">Verified</span>
                </div>
              </div>

              <div className="p-6">
                <h3 className="text-xl font-bold mb-2 group-hover:text-emerald-400 transition-colors line-clamp-1">
                  {cert.title}
                </h3>
                <p className="text-slate-400 text-sm mb-4">Ngày cấp: {cert.issueDate}</p>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-mono text-slate-500 bg-slate-800/50 p-2 rounded truncate flex-1">
                    ID: {cert.id || cert.digest}
                  </div>
                  <a 
                    href={`https://suiscan.xyz/testnet/object/${cert.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="p-2 bg-slate-800/50 rounded text-slate-400 hover:text-cyan-400 hover:bg-cyan-400/10 transition-all tooltip"
                    title="Xem trên Blockchain"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                    </svg>
                  </a>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab Content: Jobs / History */}
      {activeTab === 'history' ? (
        <div className="grid grid-cols-1 gap-4 animate-in fade-in slide-in-from-bottom-4">
          {/* Section 1: In Progress Jobs */}
          {appliedJobs.length > 0 && (
            <div className="space-y-4">
              <h4 className="text-sm font-bold text-blue-400 uppercase tracking-widest px-2">Đang trao đổi</h4>
              {appliedJobs.map((job: any, i: number) => (
                <div 
                  key={job.id || i}
                  className="p-6 bg-blue-500/5 rounded-2xl border border-blue-500/20 flex justify-between items-center group hover:bg-blue-500/10 transition-all"
                >
                  <div className="flex-1">
                    <h3 className="text-xl font-bold text-white group-hover:text-blue-400 transition-colors">{job.title}</h3>
                    <p className="text-xs text-slate-500 font-mono mt-1">ID: {job.id}</p>
                    <div className="mt-2">
                      <span className="px-2 py-1 bg-blue-500/20 text-blue-400 text-[10px] font-bold rounded uppercase">
                        Đang xử lý
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-500 uppercase">Phần thưởng</p>
                    <p className="text-xl font-bold text-blue-400 mb-2">
                      {(Number(job.reward) / 1_000_000_000).toFixed(2)} SUI
                    </p>
                    <button 
                      onClick={() => setChatJob({ 
                        objectId: job.id, 
                        content: { fields: { title: job.title, reward: job.reward, status: 1, employer: job.employer } } 
                      })}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-lg transition-all"
                    >
                      Vào Chat &rarr;
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Section 2: Completed Jobs */}
          <div className="space-y-4">
            <h4 className="text-sm font-bold text-emerald-400 uppercase tracking-widest px-2">Đã hoàn thành</h4>
            {myCompletedJobs.length === 0 && appliedJobs.length === 0 ? (
              <div className="p-20 text-center bg-slate-900/30 rounded-3xl border border-dashed border-slate-800">
                <p className="text-slate-500 italic">Bạn chưa tham gia công việc nào.</p>
              </div>
            ) : myCompletedJobs.length === 0 ? (
              <div className="p-10 text-center text-slate-500 text-sm italic">Chưa có công việc nào hoàn thành.</div>
            ) : (
              myCompletedJobs.map((job: any, i: number) => (
              <div 
                key={job.id || i}
                className="p-6 bg-slate-900/50 rounded-2xl border border-emerald-500/20 flex justify-between items-center group"
              >
                <div className="flex-1">
                  <h3 className="text-xl font-bold text-white group-hover:text-emerald-400 transition-colors">{job.title}</h3>
                  <p className="text-xs text-slate-500 font-mono mt-1">ID: {job.id}</p>
                  <div className="mt-2">
                    <span className="px-2 py-1 bg-emerald-500/10 text-emerald-400 text-[10px] font-bold rounded uppercase border border-emerald-500/20">
                      Đã thanh toán
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500 uppercase">Đã nhận</p>
                  <p className="text-2xl font-black text-emerald-400">
                    {(Number(job.reward) / 1_000_000_000).toFixed(2)} SUI
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    ) : activeTab === 'jobs' && (
        <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4">
          <div className="flex gap-3">
            <input
              type="text"
              className="max-w-[340px]"
              placeholder="🔍 Tìm kiếm việc làm..."
              value={jobSearch}
              onChange={(e) => setJobSearch(e.target.value)}
            />
          </div>

          {loading ? (
            <div className="text-center py-20 text-slate-500 italic">Đang tải danh sách công việc từ blockchain...</div>
          ) : filteredJobs.length === 0 ? (
            <div className="text-center py-20 bg-slate-900/30 rounded-2xl border border-dashed border-slate-800 text-slate-500">
              Chưa có cơ hội việc làm nào hiện tại.
            </div>
          ) : (
            filteredJobs.map((job: any, i: number) => {
              const reward = job.reward ? (Number(job.reward) / 1_000_000_000).toFixed(2) : '0';
              const statusLabel = job.status === 'COMPLETED' ? 'Hoàn thành' : job.status === 'IN_PROGRESS' ? 'Đang thực hiện' : 'Mở';
              const statusClass = job.status === 'COMPLETED' ? 'bg-emerald-500/20 text-emerald-400' : job.status === 'IN_PROGRESS' ? 'bg-blue-500/20 text-blue-400' : 'bg-slate-700 text-slate-400';
              
              return (
                <div 
                  key={job.id || i} 
                  className="p-6 bg-slate-900/50 rounded-2xl border border-slate-800 flex justify-between items-center group hover:border-blue-500/30 transition-all"
                >
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-white group-hover:text-blue-400 transition-colors">{job.title}</h3>
                    <p className="text-xs text-slate-500 font-mono mt-1">ID: {job.id}</p>
                    <div className="mt-3 flex gap-2">
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${statusClass}`}>
                        {statusLabel}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-500 uppercase mb-1">Phần thưởng</p>
                    <p className="text-2xl font-black text-blue-400">{reward} SUI</p>
                    <button 
                      onClick={() => setChatJob({ 
                        objectId: job.id, 
                        content: { fields: { title: job.title, reward: job.reward, status: 0, employer: job.employer } } 
                      })}
                      className="mt-3 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-lg transition-all"
                    >
                      Ứng tuyển ngay
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Certificate Detail Modal */}
      {selectedCert && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 backdrop-blur-md bg-black/60 animate-in fade-in duration-300">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-xl w-full p-6 relative shadow-2xl overflow-hidden">
            <button 
              onClick={() => setSelectedCert(null)}
              className="absolute top-4 right-4 z-50 w-8 h-8 flex items-center justify-center bg-slate-800 rounded-full text-slate-400 hover:text-white transition-colors"
            >
              ✕
            </button>
            
            <div className="relative z-10">
              <h2 className="text-2xl font-bold bg-gradient-to-r from-white via-emerald-100 to-emerald-300 bg-clip-text text-transparent mb-1 drop-shadow-sm">
                {selectedCert.data?.content?.fields?.certificate_name}
              </h2>
              <p className="text-emerald-400 text-sm font-medium mb-4">Chứng chỉ số On-Chain Xác Thực</p>
              
              <div className="aspect-[4/3] rounded-2xl bg-slate-800 mb-5 overflow-hidden border border-slate-700 shadow-inner flex items-center justify-center">
                {selectedCert.data?.content?.fields?.image_url ? (
                  <img 
                    src={selectedCert.data?.content?.fields?.image_url} 
                    alt="Certificate"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-center text-slate-500">
                    Không có ảnh chứng chỉ
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-slate-500 mb-1 uppercase tracking-widest text-[10px]">Sinh Viên</p>
                  <p className="text-white font-bold text-base">{selectedCert.data?.content?.fields?.full_name}</p>
                </div>
                <div>
                  <p className="text-slate-500 mb-1 uppercase tracking-widest text-[10px]">Mã SV</p>
                  <p className="text-white font-bold text-base">{selectedCert.data?.content?.fields?.student_id}</p>
                </div>
              </div>
            </div>

            {/* Decorative background */}
            <div className="absolute -top-24 -left-24 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl"></div>
            <div className="absolute -bottom-24 -right-24 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl"></div>
          </div>
        </div>
      )}
    </div>
  );
}
