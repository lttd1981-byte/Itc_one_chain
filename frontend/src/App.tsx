import {
  ConnectButton,
  createNetworkConfig,
  SuiClientProvider,
  useCurrentAccount,
  useDisconnectWallet,
  useSuiClientQuery,
  WalletProvider,
} from '@mysten/dapp-kit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import '@mysten/dapp-kit/dist/index.css';
import { AdminPanel } from './components/AdminPanel';
import { EmployerDashboard } from './components/EmployerDashboard';
import { StudentPortal } from './components/StudentPortal';

const ADMIN_ADDRESS = '0x0359b7587ca11bd9ea3866722fcf4fa780ecf7eefc82911251037dfa27238282';
const PACKAGE_ID = import.meta.env.VITE_PACKAGE_ID || '0xYOUR_PACKAGE_ID_HERE';
const OLD_PACKAGE_ID = '0xde5cb0a095ae9d72d0beea94cbafaf330a79ed4f9c847fe35245b8fe8b83928b';
const CERT_TYPE = `${PACKAGE_ID}::contractsitc_onchain_resume::ITCCertificate`;
const OLD_CERT_TYPE = `${OLD_PACKAGE_ID}::contractsitc_onchain_resume::ITCCertificate`;

const { networkConfig } = createNetworkConfig({
  testnet: { url: 'https://fullnode.testnet.sui.io:443', network: 'testnet' },
  mainnet: { url: 'https://fullnode.mainnet.sui.io:443', network: 'mainnet' },
  devnet: { url: 'https://fullnode.devnet.sui.io:443', network: 'devnet' },
});
const queryClient = new QueryClient();
const APP_LOGO_SRC = '/logo.png';

function MainApp() {
  const account = useCurrentAccount();
  const { mutate: disconnect } = useDisconnectWallet();
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [userName, setUserName] = useState<string | null>(localStorage.getItem(`user_name_${account?.address}`));
  const [tempName, setTempName] = useState('');

  useEffect(() => {
    if (account?.address) {
      const savedName = localStorage.getItem(`user_name_${account.address}`);
      setUserName(savedName);
    }
  }, [account?.address]);

  const handleSaveName = () => {
    if (!tempName.trim()) return;
    localStorage.setItem(`user_name_${account?.address}`, tempName.trim());
    setUserName(tempName.trim());
    window.dispatchEvent(new CustomEvent('app-toast', { detail: { message: 'Đã lưu tên của bạn', type: 'success' } }));
  };

  useEffect(() => {
    const onToast = (event: Event) => {
      const custom = event as CustomEvent;
      setToast(custom.detail);
      window.setTimeout(() => setToast(null), 3000);
    };

    window.addEventListener('app-toast', onToast as EventListener);
    return () => window.removeEventListener('app-toast', onToast as EventListener);
  }, []);

  const { data: ownedObjects, isLoading } = useSuiClientQuery(
    'getOwnedObjects',
    {
      owner: account?.address as string,
      filter: { StructType: CERT_TYPE },
      options: { showContent: true },
    },
    {
      enabled: !!account?.address,
    },
  );

  // Also check for certs from the old package
  const { data: oldOwnedObjects } = useSuiClientQuery(
    'getOwnedObjects',
    {
      owner: account?.address as string,
      filter: { StructType: OLD_CERT_TYPE },
      options: { showContent: true },
    },
    {
      enabled: !!account?.address,
    },
  );

  // Merge certs from both old and new package
  const certs = [...(ownedObjects?.data || []), ...(oldOwnedObjects?.data || [])];

  const roleState = useMemo(() => {
    if (!account) {
      return {
        role: 'guest',
        label: 'Guest',
        badgeClass: 'bg-slate-800 text-slate-300 border-slate-700',
        PanelComponent: null,
      };
    }

    if (account.address === ADMIN_ADDRESS) {
      return {
        role: 'admin',
        label: 'ADMIN',
        displayName: 'Hệ thống Admin',
        badgeClass: 'border border-[#00d1ff]/35 bg-[#00d1ff]/15 text-[11px] text-[#00d1ff]',
        PanelComponent: () => <AdminPanel displayName="Hệ thống Admin" />,
      };
    }

    if (certs.length > 0) {
      const studentName = (certs[0].data as any)?.content?.fields?.full_name;
      const displayName = studentName || 'Sinh viên';
      return {
        role: 'student',
        label: 'STUDENT',
        displayName: displayName,
        badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
        PanelComponent: () => (
          <StudentPortal 
            certs={certs} 
            accountAddress={account?.address || ''} 
            displayName={displayName}
          />
        ),
      };
    }

    return {
      role: 'employer',
      label: 'EMPLOYER',
      displayName: userName || 'Nhà tuyển dụng',
      badgeClass: 'bg-slate-800 text-slate-300 border-slate-700',
      PanelComponent: () => (
        <EmployerDashboard displayName={userName || 'Nhà tuyển dụng'} />
      ),
    };
  }, [account, certs, userName]);

  if (!account) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0a0c14]">
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute -left-[10%] -top-[30%] h-[70%] w-[70%] rounded-full bg-cyan-500/10 blur-[120px]" />
          <div className="absolute -bottom-[30%] -right-[10%] h-[70%] w-[70%] rounded-full bg-indigo-500/10 blur-[120px]" />
        </div>

        <div className="relative z-10 w-full max-w-[460px] rounded-[32px] border border-slate-800 bg-[#16171d]/90 p-10 text-center shadow-2xl shadow-black/50 backdrop-blur-xl">
          <div className="mb-6 flex justify-center">
            <div className="flex items-center gap-3">
              <img
                src={APP_LOGO_SRC}
                alt=""
                width={48}
                height={48}
                className="h-12 w-12 rounded-full object-cover shadow-lg shadow-black/40 ring-1 ring-white/10"
              />
              <span className="text-2xl font-bold tracking-tight text-white">SUI CertChain</span>
            </div>
          </div>

          <h1 className="mb-2 text-2xl font-bold text-white">Kết nối ví SUI của bạn</h1>
          <p className="mb-10 text-sm text-slate-400">Quản lý chứng chỉ NFT, tuyển dụng và chat on-chain trong một workspace.</p>

          <div className="flex justify-center [&_button]:!w-full [&_button]:!rounded-xl [&_button]:!bg-white [&_button]:!py-4 [&_button]:!font-bold [&_button]:!text-slate-900 [&_button]:!shadow-lg [&_button]:hover:!bg-slate-100">
            <ConnectButton />
          </div>

          <p className="mt-8 text-xs text-slate-500">
            Sau khi kết nối, giao diện sẽ tự nhận diện vai trò hiện tại của ví.
          </p>
        </div>
      </div>
    );
  }

  // FORCE NAME MODAL for Employers/Users without a name
  if (roleState.role === 'employer' && !userName) {
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0a0c14]/95 backdrop-blur-md">
        <div className="w-full max-w-md p-8 bg-[#16171d] rounded-3xl border border-purple-500/30 shadow-2xl">
          <h2 className="text-2xl font-bold text-white mb-2">Chào mừng bạn!</h2>
          <p className="text-slate-400 text-sm mb-6">Vui lòng đặt tên hiển thị để tiếp tục sử dụng các tính năng tuyển dụng và chat.</p>
          
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1.5 uppercase tracking-wider">Tên của bạn / Tên công ty</label>
              <input 
                type="text"
                value={tempName}
                onChange={(e) => setTempName(e.target.value)}
                placeholder="Ví dụ: Nguyễn Văn A hoặc ITC Corp"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-4 text-white outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                autoFocus
              />
            </div>
            <button 
              onClick={handleSaveName}
              disabled={!tempName.trim()}
              className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 py-4 rounded-xl font-bold text-white shadow-lg shadow-purple-600/20 disabled:opacity-50 transition-all"
            >
              Tiếp tục
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0a0c14]">
        <div className="h-12 w-12 animate-spin rounded-full border-b-2 border-t-2 border-cyan-500" />
      </div>
    );
  }

  const PanelComponent = roleState.PanelComponent || EmployerDashboard;

  return (
    <div className="min-h-screen bg-[#0a0c14] font-sans text-slate-200 selection:bg-cyan-500/30">
      {toast && (
        <div className={`fixed bottom-8 right-8 z-[200] rounded-2xl border px-4 py-3 shadow-2xl ${toast.type === 'success' ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300' : toast.type === 'error' ? 'border-red-500/20 bg-red-500/10 text-red-300' : 'border-cyan-500/20 bg-cyan-500/10 text-cyan-300'}`}>
          {toast.message}
        </div>
      )}
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#0a0c14]/95 backdrop-blur-md">
        <div className="mx-auto flex h-[72px] w-full max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="relative flex h-9 w-9 shrink-0 overflow-hidden rounded-full ring-1 ring-white/10">
                <img src={APP_LOGO_SRC} alt="" width={36} height={36} className="h-full w-full object-cover" />
              </span>
              <span className="truncate text-lg font-bold tracking-tight text-white sm:text-xl">SUI CertChain</span>
            </div>
            {roleState.role === 'admin' && (
              <div className="flex items-center gap-2 rounded-[10px] border border-white/[0.08] bg-[#1a1d29] px-2.5 py-1.5 sm:px-3 sm:py-2">
                <svg className="h-4 w-4 text-[#00d1ff]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 15a3 3 0 100-6 3 3 0 000 6z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z" />
                </svg>
                <span className="text-sm font-semibold text-[#00d1ff]">Admin Panel</span>
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-3 sm:gap-4">
            <div className="flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/[0.08] px-2 py-1.5 text-[10px] font-medium text-emerald-400 sm:px-3 sm:text-xs">
              <span className="h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(34,197,94,0.7)]" />
              SUI Testnet
            </div>

            <div className="flex items-center gap-2 rounded-[12px] border border-white/[0.08] bg-[#1a1d29] py-1.5 pl-2 pr-2.5 sm:pl-2.5">
              <div className="h-8 w-8 shrink-0 rounded-full bg-gradient-to-tr from-[#00d2ff] to-[#9d50bb]" />
              <span className="max-w-[88px] truncate font-mono text-[11px] font-medium text-white sm:max-w-none sm:text-sm">
                {account.address.slice(0, 6)}...{account.address.slice(-4)}
              </span>
              <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold tracking-wide ${roleState.badgeClass}`}>
                {roleState.label}
              </span>
            </div>

            <button
              type="button"
              onClick={() => disconnect()}
              className="whitespace-nowrap text-sm text-slate-500 transition-colors hover:text-slate-300"
            >
              Ngắt kết nối
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1280px] animate-in fade-in slide-in-from-bottom-4 px-4 py-8 duration-500 sm:px-6 lg:px-8">
        <PanelComponent />
      </main>
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <SuiClientProvider networks={networkConfig} defaultNetwork="testnet">
        <WalletProvider autoConnect={true}>
          <MainApp />
        </WalletProvider>
      </SuiClientProvider>
    </QueryClientProvider>
  );
}
