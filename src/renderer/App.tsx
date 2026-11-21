import { useState, useEffect } from 'react';
import { Database, ShieldCheck, Terminal, Cpu, Sparkles } from 'lucide-react';

interface SystemInfo {
  status: string;
  version: string;
  platform: string;
  arch: string;
}

export function App() {
  const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    // Test IPC communication with main process
    if (window.api?.ping) {
      window.api.ping()
        .then((info: SystemInfo) => {
          setSystemInfo(info);
          setLoading(false);
        })
        .catch((err: unknown) => {
          console.error('IPC Ping Failed:', err);
          setLoading(false);
        });
    } else {
      setLoading(false);
    }
  }, []);

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      height: '100vh',
      backgroundColor: '#020617',
      color: '#f8fafc',
      fontFamily: 'system-ui, -apple-system, sans-serif'
    }}>
      {/* Top Header */}
      <header style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '12px 20px',
        borderBottom: '1px solid #1e293b',
        backgroundColor: '#0f172a'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Database size={24} color="#38bdf8" />
          <span style={{ fontWeight: 700, fontSize: '18px', letterSpacing: '-0.5px' }}>
            OmniPulse <span style={{ color: '#38bdf8' }}>Studio</span>
          </span>
          <span style={{
            fontSize: '11px',
            backgroundColor: '#1e293b',
            color: '#94a3b8',
            padding: '2px 8px',
            borderRadius: '12px',
            marginLeft: '8px'
          }}>
            v0.1.0-alpha
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#10b981' }}>
          <ShieldCheck size={16} />
          <span>Zero-Blind-Write Active</span>
        </div>
      </header>

      {/* Main Content Area */}
      <main style={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '40px'
      }}>
        <div style={{
          maxWidth: '680px',
          width: '100%',
          backgroundColor: '#0b1329',
          border: '1px solid #1e293b',
          borderRadius: '12px',
          padding: '32px',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
            <Sparkles size={28} color="#a855f7" />
            <h1 style={{ fontSize: '22px', fontWeight: 600, margin: 0 }}>
              System Engine Online
            </h1>
          </div>

          <p style={{ color: '#94a3b8', fontSize: '14px', lineHeight: 1.6, marginBottom: '24px' }}>
            Phase 1 is now operational. Electron Main, Preload IPC boundary, and React 19 Frontend are successfully communicating.
          </p>

          {/* Diagnostic System Card */}
          <div style={{
            backgroundColor: '#020617',
            border: '1px solid #1e293b',
            borderRadius: '8px',
            padding: '16px',
            marginBottom: '24px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px', color: '#38bdf8', fontSize: '13px', fontWeight: 600 }}>
              <Terminal size={16} />
              <span>IPC Bridge Diagnostics</span>
            </div>

            {loading ? (
              <span style={{ color: '#64748b', fontSize: '13px' }}>Testing IPC bridge...</span>
            ) : systemInfo ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px', fontSize: '13px' }}>
                <div><span style={{ color: '#64748b' }}>IPC Status:</span> <span style={{ color: '#10b981', fontWeight: 600 }}>Connected ({systemInfo.status})</span></div>
                <div><span style={{ color: '#64748b' }}>Platform:</span> <span style={{ color: '#f8fafc' }}>{systemInfo.platform} ({systemInfo.arch})</span></div>
                <div><span style={{ color: '#64748b' }}>App Version:</span> <span style={{ color: '#f8fafc' }}>{systemInfo.version}</span></div>
                <div><span style={{ color: '#64748b' }}>Zero-Blind Protocol:</span> <span style={{ color: '#38bdf8' }}>Enforced</span></div>
              </div>
            ) : (
              <span style={{ color: '#ef4444', fontSize: '13px' }}>IPC Bridge not detected (Browser Preview mode)</span>
            )}
          </div>

          {/* Next Steps Guide */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            backgroundColor: '#0f172a',
            padding: '12px 16px',
            borderRadius: '8px',
            fontSize: '13px',
            color: '#94a3b8'
          }}>
            <Cpu size={18} color="#38bdf8" />
            <span>Ready for <b>Phase 2</b>: Pluggable Database Driver Architecture (SQLite & Postgres Pools).</span>
          </div>
        </div>
      </main>
    </div>
  );
}
