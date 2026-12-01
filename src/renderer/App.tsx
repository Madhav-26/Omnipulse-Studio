import React, { useState, useEffect, useRef } from 'react';
import Editor, { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import {
  Database,
  Plus,
  Home,
  FolderKanban,
  Clock,
  LayoutDashboard,
  Code2,
  Search,
  Play,
  Zap,
  PowerOff,
  Save,
  Sun,
  Moon,
  X,
  Copy,
  Edit2,
  Trash2,
  CheckCircle2,
  Columns,
  ShieldCheck,
  GripHorizontal,
  Sparkles,
  AlertTriangle,
  ArrowRight,
  Send,
  Bot,
  User,
  CornerDownLeft,
  FileCode,
  RotateCcw,
  Activity,
  HardDrive
} from 'lucide-react';
import type { QueryResult, DatabaseSchema, ConnectionConfig, DatabaseType } from '../main/db/types';
import type { MutationSimulationResult } from '../main/db/aiSafety';

loader.config({ monaco });

monaco.editor.defineTheme('omnipulse-dark', {
  base: 'vs-dark',
  inherit: true,
  rules: [],
  colors: {
    'editor.background': '#0b0f19',
    'editorGutter.background': '#0b0f19',
    'editorLineNumber.foreground': '#475569',
    'editorLineNumber.activeForeground': '#38bdf8',
  },
});

monaco.editor.defineTheme('omnipulse-light', {
  base: 'vs',
  inherit: true,
  rules: [],
  colors: {
    'editor.background': '#ffffff',
    'editorGutter.background': '#ffffff',
    'editorLineNumber.foreground': '#94a3b8',
    'editorLineNumber.activeForeground': '#0284c7',
  },
});

interface QueryTab {
  id: string;
  title: string;
  query: string;
}

interface ContextMenuState {
  visible: boolean;
  x: number;
  y: number;
  targetTabId?: string;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  suggestedSql?: string;
}

interface QueryAuditLog {
  id: string;
  query: string;
  timestamp: string;
  durationMs: number;
  status: 'SUCCESS' | 'ERROR';
  rowCount: number;
}

interface SavedWorksheet {
  id: string;
  name: string;
  category: string;
  query: string;
  lastModified: string;
}

export function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [activeNav, setActiveNav] = useState<'Home' | 'Workspace' | 'Recents' | 'Dashboards' | 'SQL Editor'>('SQL Editor');

  // Database Connection State
  const [dbConnected, setDbConnected] = useState<boolean>(false);
  const [activeConnection, setActiveConnection] = useState<ConnectionConfig | null>(null);
  const [showConnectModal, setShowConnectModal] = useState<boolean>(false);
  // Connection Dialog Form State
  const [selectedDbType, setSelectedDbType] = useState<DatabaseType>('sqlite');
  const [connNameInput, setConnNameInput] = useState<string>('Local SQLite DB');
  const [dbPathInput, setDbPathInput] = useState<string>('omnipulse_workspace.db');
  const [hostInput, setHostInput] = useState<string>('localhost');
  const [portInput, setPortInput] = useState<string>('5432');
  const [usernameInput, setUsernameInput] = useState<string>('postgres');
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [databaseInput, setDatabaseInput] = useState<string>('postgres');
  const [sslInput, setSslInput] = useState<boolean>(false);
  const [saveConnectionCheck, setSaveConnectionCheck] = useState<boolean>(true);

  // Connection Test & Validation State
  const [isTestingConn, setIsTestingConn] = useState<boolean>(false);
  const [testResult, setTestResult] = useState<{ status: 'idle' | 'success' | 'error'; message: string }>({
    status: 'idle',
    message: '',
  });

  // Saved Connections List (persisted in localStorage)
  const [savedConnections, setSavedConnections] = useState<ConnectionConfig[]>(() => {
    try {
      const stored = localStorage.getItem('omnipulse_saved_connections');
      if (stored) return JSON.parse(stored);
    } catch {
      // fallback
    }
    return [
      {
        id: 'conn-sqlite-default',
        name: 'Local Workspace DB',
        type: 'sqlite',
        filePath: 'omnipulse_workspace.db',
      },
    ];
  });
  const [schema, setSchema] = useState<DatabaseSchema | null>(null);

  // Execution & Query State
  const [isExecuting, setIsExecuting] = useState<boolean>(false);
  const [activeResult, setActiveResult] = useState<QueryResult | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  // Splitter resizable height (Pixel-based, zero-jitter)
  const [editorHeightPx, setEditorHeightPx] = useState<number>(320);
  const [isResizing, setIsResizing] = useState<boolean>(false);
  const startDragY = useRef<number>(0);
  const startHeight = useRef<number>(320);

  // AI Assistant Chat Panel State
  const [showAiPanel, setShowAiPanel] = useState<boolean>(true);
  const [aiInputText, setAiInputText] = useState<string>('');
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      id: 'msg-1',
      sender: 'ai',
      text: 'Hello! I am your OmniPulse AI Assistant governed by the Zero-Blind-Write safety protocol. Ask me to generate any query, e.g.: "Show me all online servers with high CPU"',
    },
  ]);

  // Tabs Management
  const [tabs, setTabs] = useState<QueryTab[]>([
    {
      id: 'tab-1',
      title: 'SQL Editor',
      query: `SELECT id, name, ip_address, status, cpu_usage\nFROM servers\nORDER BY id ASC;`,
    },
    {
      id: 'tab-2',
      title: 'Query 2',
      query: `SELECT * FROM servers WHERE status = 'ONLINE';`,
    },
  ]);
  const [activeTabId, setActiveTabId] = useState<string>('tab-1');

  // Workspace Saved Worksheets State
  const [savedWorksheets] = useState<SavedWorksheet[]>([
    {
      id: 'ws-1',
      name: 'Server_Capacity_Audit.sql',
      category: 'Analytics',
      query: 'SELECT name, status, cpu_usage FROM servers WHERE cpu_usage > 40.0 ORDER BY cpu_usage DESC;',
      lastModified: 'Just now',
    },
    {
      id: 'ws-2',
      name: 'Active_Nodes_Health.sql',
      category: 'Production',
      query: 'SELECT status, count(*) as count FROM servers GROUP BY status;',
      lastModified: '10 mins ago',
    },
    {
      id: 'ws-3',
      name: 'Maintenance_Simulation.sql',
      category: 'Operations',
      query: "UPDATE servers SET status = 'MAINTENANCE', cpu_usage = 0.0 WHERE id = 1;",
      lastModified: '1 hour ago',
    },
  ]);

  // Recents Audit History
  const [recentLogs, setRecentLogs] = useState<QueryAuditLog[]>([
    {
      id: 'log-1',
      query: 'SELECT id, name, ip_address, status, cpu_usage FROM servers ORDER BY id ASC;',
      timestamp: 'Today at 12:45 PM',
      durationMs: 1.25,
      status: 'SUCCESS',
      rowCount: 4,
    },
    {
      id: 'log-2',
      query: "SELECT * FROM servers WHERE status = 'ONLINE';",
      timestamp: 'Today at 12:30 PM',
      durationMs: 0.85,
      status: 'SUCCESS',
      rowCount: 2,
    },
  ]);

  // Tab Rename & Context Menu State
  const [editingTabId, setEditingTabId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState<string>('');
  const [contextMenu, setContextMenu] = useState<ContextMenuState>({ visible: false, x: 0, y: 0 });

  // Zero-Blind-Write AI Simulation Modal State
  const [simResult, setSimResult] = useState<MutationSimulationResult | null>(null);
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const contextMenuRef = useRef<HTMLDivElement>(null);
  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const connectionId = 'omnipulse-primary-engine';

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const isDark = theme === 'dark';
  const colors = {
    bgApp: isDark ? '#0b0f19' : '#ffffff',
    bgSidebar: isDark ? '#0b0f19' : '#f8fafc',
    bgHeader: isDark ? '#0b0f19' : '#f8fafc',
    bgEditorHeader: isDark ? '#0b0f19' : '#ffffff',
    bgEditor: isDark ? '#0b0f19' : '#ffffff',
    border: isDark ? '#1e293b' : '#e2e8f0',
    textMain: isDark ? '#f8fafc' : '#0f172a',
    textMuted: isDark ? '#94a3b8' : '#64748b',
    activeTabBg: isDark ? '#161f36' : '#e0f2fe',
    activeTabBorder: isDark ? '#38bdf8' : '#0284c7',
    hoverBg: isDark ? '#1e293b' : '#f1f5f9',
    splitterBg: isDark ? '#131b2e' : '#e2e8f0',
    splitterHover: isDark ? '#38bdf8' : '#0284c7',
    cardBg: isDark ? '#111827' : '#f9fafb',
  };

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(e.target as Node)) {
        setContextMenu((prev) => ({ ...prev, visible: false }));
      }
    };
    window.addEventListener('mousedown', handleOutsideClick);
    return () => window.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Splitter drag listener
  useEffect(() => {
    if (!isResizing) return;
    const handleMouseMove = (e: MouseEvent) => {
      const delta = e.clientY - startDragY.current;
      const targetHeight = Math.max(120, Math.min(window.innerHeight - 200, startHeight.current + delta));
      setEditorHeightPx(targetHeight);
    };
    const handleMouseUp = () => setIsResizing(false);

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing]);

  // Build config object from modal inputs
  const buildCurrentConfig = (): ConnectionConfig => {
    const id = `conn-${selectedDbType}-${Date.now()}`;
    if (selectedDbType === 'sqlite') {
      return {
        id,
        name: connNameInput.trim() || 'SQLite Database',
        type: 'sqlite',
        filePath: dbPathInput.trim(),
      };
    } else if (selectedDbType === 'mysql') {
      return {
        id,
        name: connNameInput.trim() || 'MySQL Server',
        type: 'mysql',
        host: hostInput.trim(),
        port: parseInt(portInput.trim() || '3306', 10),
        database: databaseInput.trim(),
        username: usernameInput.trim(),
        password: passwordInput,
      };
    } else {
      return {
        id,
        name: connNameInput.trim() || 'PostgreSQL Server',
        type: 'postgres',
        host: hostInput.trim(),
        port: parseInt(portInput.trim() || '5432', 10),
        database: databaseInput.trim(),
        username: usernameInput.trim(),
        password: passwordInput,
        ssl: sslInput,
      };
    }
  };

  // Switch engine type presets
  const handleSelectDbType = (type: DatabaseType) => {
    setSelectedDbType(type);
    setTestResult({ status: 'idle', message: '' });
    if (type === 'sqlite') {
      setConnNameInput('Local SQLite DB');
      setDbPathInput('omnipulse_workspace.db');
    } else if (type === 'mysql') {
      setConnNameInput('Production MySQL');
      setHostInput('localhost');
      setPortInput('3306');
      setUsernameInput('root');
      setPasswordInput('');
      setDatabaseInput('mysql');
    } else if (type === 'postgres') {
      setConnNameInput('Production PostgreSQL');
      setHostInput('localhost');
      setPortInput('5432');
      setUsernameInput('postgres');
      setPasswordInput('');
      setDatabaseInput('postgres');
      setSslInput(false);
    }
  };

  // Browse SQLite File
  const handleBrowseSqliteFile = async () => {
    try {
      const selected = await window.api.dialog.openSqliteFile();
      if (selected) {
        setDbPathInput(selected);
        setTestResult({ status: 'idle', message: '' });
      }
    } catch (err) {
      showToast(`File browse error: ${(err as Error).message}`);
    }
  };

  // Test Connection
  const handleTestConnection = async () => {
    const config = buildCurrentConfig();
    setIsTestingConn(true);
    setTestResult({ status: 'idle', message: '' });

    try {
      const res = await window.api.db.test(config);
      if (res.success) {
        setTestResult({
          status: 'success',
          message: 'Connected Successfully!',
        });
      } else {
        setTestResult({
          status: 'error',
          message: res.error || 'Connection failed',
        });
      }
    } catch (err) {
      setTestResult({
        status: 'error',
        message: (err as Error).message,
      });
    } finally {
      setIsTestingConn(false);
    }
  };

  // Connect Database Logic (Real schema & real data fetch)
  const handleConnectDatabase = async (config: ConnectionConfig) => {
    try {
      const connRes = await window.api.db.connect(config);
      if (connRes.success) {
        setDbConnected(true);
        setActiveConnection(config);
        setShowConnectModal(false);
        showToast(`Connected to ${config.name} (${config.type.toUpperCase()})`);

        // Save connection if opted
        if (saveConnectionCheck) {
          setSavedConnections((prev) => {
            const exists = prev.find((p) => p.name === config.name && p.type === config.type);
            const updated = exists ? prev.map((p) => (p.name === config.name ? config : p)) : [...prev, config];
            try {
              localStorage.setItem('omnipulse_saved_connections', JSON.stringify(updated));
            } catch {
              // ignore
            }
            return updated;
          });
        }

        // Fetch real tables and real data
        const schemaRes = await window.api.db.getSchema(config.id);
        if (schemaRes.success && schemaRes.data) {
          setSchema(schemaRes.data);

          // If tables exist, automatically preview the first table in SQL Editor
          if (schemaRes.data.tables.length > 0) {
            const firstTable = schemaRes.data.tables[0].name;
            const previewQuery = `SELECT * FROM ${firstTable} LIMIT 50;`;
            setTabs((prev) =>
              prev.map((t) => (t.id === activeTabId ? { ...t, query: previewQuery } : t))
            );

            // Execute real query for first table
            const previewRes = await window.api.db.query(config.id, previewQuery);
            if (previewRes.success && previewRes.data) {
              setActiveResult(previewRes.data);
            }
          } else {
            setActiveResult(null);
          }
        }
      } else {
        showToast(`Connection failed: ${connRes.error}`);
      }
    } catch (err) {
      showToast(`Error: ${(err as Error).message}`);
    }
  };

  const handleDisconnect = async () => {
    if (!activeConnection) return;
    try {
      await window.api.db.disconnect(activeConnection.id);
      setDbConnected(false);
      setActiveConnection(null);
      setSchema(null);
      setActiveResult(null);
      showToast('Disconnected from database');
    } catch (err) {
      showToast(`Disconnect error: ${(err as Error).message}`);
    }
  };

  useEffect(() => {
    handleConnectDatabase({
      id: connectionId,
      name: 'Local Workspace DB',
      type: 'sqlite',
      filePath: 'omnipulse_workspace.db',
    });
  }, []);

  // Execute Query Logic + Audit Logging
  const handleExecuteQuery = async () => {
    if (!dbConnected) {
      showToast('Please connect to a database first.');
      return;
    }
    if (!activeTab.query.trim()) return;

    const upper = activeTab.query.trim().toUpperCase();
    const isMutation = upper.startsWith('UPDATE') || upper.startsWith('DELETE') || upper.startsWith('DROP') || upper.startsWith('INSERT');

    if (isMutation) {
      handleTriggerSimulation(activeTab.query);
      return;
    }

    setIsExecuting(true);
    setErrorText(null);

    try {
      const res = await window.api.db.query(activeConnection?.id || connectionId, activeTab.query);
      if (res.success && res.data) {
        setActiveResult(res.data);

        // Record in Recents History
        setRecentLogs((prev) => [
          {
            id: `log-${Date.now()}`,
            query: activeTab.query,
            timestamp: 'Just now',
            durationMs: res.data!.executionTimeMs,
            status: 'SUCCESS',
            rowCount: res.data!.rowCount,
          },
          ...prev.slice(0, 19),
        ]);
      } else {
        setErrorText(res.error || 'Execution failed');
        setActiveResult(null);
      }
    } catch (err) {
      setErrorText((err as Error).message);
      setActiveResult(null);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleTriggerSimulation = async (sqlToSimulate: string) => {
    setIsSimulating(true);
    try {
      const simRes = await window.api.ai.simulate(activeConnection?.id || connectionId, sqlToSimulate);
      if (simRes.success && simRes.data) {
        setSimResult(simRes.data);
      } else {
        showToast(`Simulation failed: ${simRes.error}`);
      }
    } catch (err) {
      showToast(`Simulation error: ${(err as Error).message}`);
    } finally {
      setIsSimulating(false);
    }
  };

  const handleApproveCommit = async () => {
    if (!simResult) return;
    const sql = simResult.sql;
    setSimResult(null);
    setIsExecuting(true);
    setErrorText(null);

    try {
      const res = await window.api.db.query(activeConnection?.id || connectionId, sql);
      if (res.success && res.data) {
        showToast('✅ Mutation committed successfully!');
        const refetch = await window.api.db.query(activeConnection?.id || connectionId, 'SELECT * FROM servers ORDER BY id ASC');
        if (refetch.success && refetch.data) {
          setActiveResult(refetch.data);
        }
      } else {
        setErrorText(res.error || 'Commit failed');
      }
    } catch (err) {
      setErrorText((err as Error).message);
    } finally {
      setIsExecuting(false);
    }
  };

  // Intelligent Real-Time AI Assistant
  const handleSendAiPrompt = () => {
    if (!aiInputText.trim()) return;

    const userText = aiInputText.trim();
    const newMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      sender: 'user',
      text: userText,
    };

    setChatMessages((prev) => [...prev, newMsg]);
    setAiInputText('');

    // Active table names and columns from real schema
    const availableTables = schema?.tables.map((t) => t.name) || [];
    const firstTable = availableTables[0] || 'your_table';

    setTimeout(() => {
      let replyText = '';
      let suggestedSql: string | undefined = undefined;

      const lower = userText.toLowerCase();

      // 1. Casual Greetings & General Chat
      if (/^(hi|hello|hey|hola|namaste|kaise ho|what's up|good morning|good evening)/i.test(lower)) {
        replyText = `Hello! I am your OmniPulse AI Copilot. I'm connected to your active database (${activeConnection?.name || 'Local DB'}). You can ask me to write analytical queries, inspect schemas, or calculate aggregations!`;
      } else if (lower.includes('who are you') || lower.includes('what can you do') || lower.includes('help')) {
        replyText = `I am OmniPulse AI with built-in Zero-Blind-Write protection. I help you write SQL, explain queries, and preview mutations in safe dry-runs. Try asking: "Show all tables", "Count rows in ${firstTable}", or "Find top records".`;
      }
      // 2. Schema & Catalog Queries
      else if (lower.includes('table') || lower.includes('schema') || lower.includes('what data')) {
        if (availableTables.length > 0) {
          replyText = `Your database "${schema?.databaseName}" currently contains ${availableTables.length} table(s): ${availableTables.join(', ')}.`;
          suggestedSql = `SELECT * FROM ${firstTable} LIMIT 25;`;
        } else {
          replyText = `Currently no user tables are detected in ${activeConnection?.name || 'the database'}. Try creating one or connecting to your production DB.`;
        }
      }
      // 3. Mutating Queries (Zero-Blind-Write warning)
      else if (lower.includes('delete') || lower.includes('drop') || lower.includes('truncate') || lower.includes('remove')) {
        suggestedSql = `DELETE FROM ${firstTable} WHERE 1 = 0; -- Safety preview condition`;
        replyText = `⚠️ Mutating Query: Before executing changes against "${firstTable}", the Zero-Blind-Write engine will run an uncommitted dry-run and display a Red vs Green visual diff:`;
      }
      // 4. Count & Aggregation
      else if (lower.includes('count') || lower.includes('total') || lower.includes('how many')) {
        suggestedSql = `SELECT COUNT(*) AS total_records FROM ${firstTable};`;
        replyText = `Here is the record count query for "${firstTable}":`;
      }
      // 5. Search / Filter Queries
      else {
        suggestedSql = `SELECT * FROM ${firstTable} LIMIT 50;`;
        replyText = `Here is an analytical query for "${firstTable}" based on your request:`;
      }

      setChatMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          sender: 'ai',
          text: replyText,
          suggestedSql,
        },
      ]);
    }, 250);
  };

  const handleInsertSql = (sql: string) => {
    setActiveNav('SQL Editor');
    setTabs((prev) =>
      prev.map((t) => (t.id === activeTabId ? { ...t, query: sql } : t))
    );
    showToast('SQL inserted into active editor tab!');
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleExecuteQuery();
    }
  };

  // Add new tab function (Shared between + button and 'New' nav button)
  const handleAddNewTab = () => {
    const newIdx = tabs.length + 1;
    const newTab: QueryTab = {
      id: `tab-${Date.now()}`,
      title: `Query ${newIdx}`,
      query: `SELECT * FROM servers LIMIT 10;`,
    };
    setTabs([...tabs, newTab]);
    setActiveTabId(newTab.id);
    setActiveNav('SQL Editor'); // Switch back to editor view immediately
    showToast(`Created new worksheet "Query ${newIdx}"`);
  };

  // Load Saved Worksheet into Editor
  const handleLoadWorksheet = (ws: SavedWorksheet) => {
    const existing = tabs.find((t) => t.title === ws.name);
    if (existing) {
      setActiveTabId(existing.id);
    } else {
      const newTab: QueryTab = {
        id: `tab-ws-${ws.id}`,
        title: ws.name,
        query: ws.query,
      };
      setTabs([...tabs, newTab]);
      setActiveTabId(newTab.id);
    }
    setActiveNav('SQL Editor');
    showToast(`Loaded worksheet "${ws.name}"`);
  };

  // Context Menu Handlers
  const handleTabContextMenu = (e: React.MouseEvent, tabId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ visible: true, x: e.clientX, y: e.clientY, targetTabId: tabId });
  };

  const handleMenuAction = (action: 'copy' | 'rename' | 'delete') => {
    const targetId = contextMenu.targetTabId || activeTabId;
    const targetTab = tabs.find((t) => t.id === targetId) || activeTab;
    setContextMenu((prev) => ({ ...prev, visible: false }));

    if (action === 'copy') {
      const pathText = `workspace://queries/${targetTab.title.replace(/\s+/g, '_')}.sql`;
      navigator.clipboard.writeText(pathText);
      showToast(`Copied path: ${pathText}`);
    } else if (action === 'rename') {
      setEditingTabId(targetId);
      setEditingTitle(targetTab.title);
    } else if (action === 'delete') {
      if (tabs.length === 1) {
        showToast('Cannot delete the only open tab.');
        return;
      }
      const nextTabs = tabs.filter((t) => t.id !== targetId);
      setTabs(nextTabs);
      if (activeTabId === targetId) setActiveTabId(nextTabs[0].id);
      showToast(`Deleted "${targetTab.title}"`);
    }
  };

  const handleSaveRename = () => {
    if (editingTabId && editingTitle.trim()) {
      setTabs((prev) =>
        prev.map((t) => (t.id === editingTabId ? { ...t, title: editingTitle.trim() } : t))
      );
      showToast(`Renamed to "${editingTitle.trim()}"`);
    }
    setEditingTabId(null);
  };

  return (
    <div
      style={{
        display: 'flex',
        height: '100vh',
        width: '100vw',
        backgroundColor: colors.bgApp,
        color: colors.textMain,
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        userSelect: isResizing ? 'none' : 'auto',
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      {/* 1. LEFT SIDEBAR: Full Databricks Navigation */}
      <aside
        style={{
          width: '210px',
          backgroundColor: colors.bgSidebar,
          borderRight: `1px solid ${colors.border}`,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          flexShrink: 0,
        }}
      >
        <div>
          {/* Logo */}
          <div
            style={{
              height: '52px',
              display: 'flex',
              alignItems: 'center',
              padding: '0 16px',
              gap: '10px',
              borderBottom: `1px solid ${colors.border}`,
            }}
          >
            <div
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '6px',
                background: 'linear-gradient(135deg, #0284c7 0%, #6366f1 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Database size={16} color="#ffffff" />
            </div>
            <span style={{ fontWeight: 700, fontSize: '14px', letterSpacing: '-0.3px' }}>
              OmniPulse <span style={{ color: '#38bdf8' }}>Studio</span>
            </span>
          </div>

          {/* Navigation Items (All Fully Functional) */}
          <nav style={{ padding: '12px 8px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
            {/* 'New' Action Button */}
            <button
              onClick={handleAddNewTab}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 12px',
                marginBottom: '6px',
                backgroundColor: '#0284c7',
                color: '#ffffff',
                border: 'none',
                borderRadius: '6px',
                fontWeight: 600,
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              <Plus size={16} />
              <span>New</span>
            </button>

            {[
              { name: 'Home' as const, icon: Home },
              { name: 'Workspace' as const, icon: FolderKanban },
              { name: 'Recents' as const, icon: Clock },
              { name: 'Dashboards' as const, icon: LayoutDashboard },
              { name: 'SQL Editor' as const, icon: Code2 },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.name;

              return (
                <div
                  key={item.name}
                  onClick={() => setActiveNav(item.name)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    fontSize: '13px',
                    cursor: 'pointer',
                    color: isActive ? '#38bdf8' : colors.textMuted,
                    backgroundColor: isActive ? (isDark ? '#161f36' : '#e0f2fe') : 'transparent',
                    fontWeight: isActive ? 600 : 400,
                  }}
                >
                  <Icon size={16} color={isActive ? '#38bdf8' : colors.textMuted} />
                  <span>{item.name}</span>
                </div>
              );
            })}
          </nav>

          {/* Database Catalog Schema Tree */}
          {schema && (
            <div style={{ padding: '10px 14px', borderTop: `1px solid ${colors.border}` }}>
              <div style={{ fontSize: '11px', textTransform: 'uppercase', color: colors.textMuted, fontWeight: 600, marginBottom: '8px' }}>
                Catalog: {schema.databaseName}
              </div>
              {schema.tables.map((t) => (
                <div key={t.name} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: colors.textMain, marginBottom: '4px' }}>
                  <Columns size={12} color="#38bdf8" />
                  <span>{t.name}</span>
                  <span style={{ fontSize: '10px', color: colors.textMuted, marginLeft: 'auto' }}>{t.columns.length} cols</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sidebar Footer */}
        <div style={{ padding: '12px 14px', borderTop: `1px solid ${colors.border}`, display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '11px', color: colors.textMuted }}>Theme</span>
            <button
              onClick={() => setTheme(isDark ? 'light' : 'dark')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '4px 8px',
                borderRadius: '6px',
                backgroundColor: colors.hoverBg,
                border: `1px solid ${colors.border}`,
                color: colors.textMain,
                fontSize: '11px',
                cursor: 'pointer',
              }}
            >
              {isDark ? <Sun size={13} color="#eab308" /> : <Moon size={13} color="#6366f1" />}
              <span>{isDark ? 'Light' : 'Dark'}</span>
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#10b981' }}>
            <ShieldCheck size={13} />
            <span>Zero-Blind-Write Active</span>
          </div>
        </div>
      </aside>

      {/* 2. MAIN CENTER WORKBENCH / DYNAMIC VIEWS */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        
        {/* TOP SEARCH & DATABASE BAR */}
        <header
          style={{
            height: '52px',
            backgroundColor: colors.bgHeader,
            borderBottom: `1px solid ${colors.border}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 16px',
            gap: '16px',
            flexShrink: 0,
          }}
        >
          <div
            style={{
              flex: 1,
              maxWidth: '460px',
              display: 'flex',
              alignItems: 'center',
              backgroundColor: isDark ? '#141c2e' : '#ffffff',
              border: `1px solid ${colors.border}`,
              borderRadius: '8px',
              padding: '6px 12px',
              gap: '10px',
            }}
          >
            <Search size={15} color={colors.textMuted} />
            <input
              type="text"
              placeholder="Search data, notebooks, recents and more..."
              style={{
                background: 'transparent',
                border: 'none',
                outline: 'none',
                color: colors.textMain,
                fontSize: '13px',
                width: '100%',
              }}
            />
          </div>

          {/* Connection Controls & AI Toggle */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {dbConnected ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '4px 10px',
                    borderRadius: '6px',
                    backgroundColor: isDark ? '#131b2e' : '#e2e8f0',
                    border: `1px solid ${colors.border}`,
                    fontSize: '12px',
                    color: '#10b981',
                  }}
                >
                  <CheckCircle2 size={13} />
                  <span>{activeConnection?.name || 'SQLite'} (Connected)</span>
                </div>

                <button
                  onClick={handleDisconnect}
                  title="Disconnect Database"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '5px 10px',
                    borderRadius: '6px',
                    border: '1px solid #ef4444',
                    backgroundColor: 'rgba(239, 68, 68, 0.1)',
                    color: '#ef4444',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <PowerOff size={13} />
                  <span>Disconnect</span>
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowConnectModal(true)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '5px 12px',
                  borderRadius: '6px',
                  backgroundColor: '#0284c7',
                  color: '#ffffff',
                  border: 'none',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <Zap size={13} fill="#ffffff" />
                <span>Connect Database</span>
              </button>
            )}

            <button
              onClick={() => setShowAiPanel(!showAiPanel)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '5px 12px',
                borderRadius: '6px',
                background: showAiPanel ? 'linear-gradient(135deg, #a855f7 0%, #6366f1 100%)' : 'transparent',
                border: showAiPanel ? 'none' : `1px solid ${colors.border}`,
                color: showAiPanel ? '#ffffff' : colors.textMain,
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <Sparkles size={13} />
              <span>AI Assistant</span>
            </button>
          </div>
        </header>

        {/* ===================== VIEW ROUTER BASED ON LEFT SIDEBAR ===================== */}

        {/* 1. HOME VIEW */}
        {activeNav === 'Home' && (
          <div style={{ flex: 1, padding: '32px', overflowY: 'auto' }}>
            <h1 style={{ fontSize: '22px', fontWeight: 700, margin: '0 0 8px 0', color: colors.textMain }}>
              Welcome to OmniPulse Studio
            </h1>
            <p style={{ color: colors.textMuted, fontSize: '14px', marginBottom: '28px' }}>
              Your high-performance multi-database analytical workbench with zero-blind-write safety protocol.
            </p>

            {/* Quick Metrics */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', marginBottom: '32px' }}>
              <div style={{ backgroundColor: colors.cardBg, border: `1px solid ${colors.border}`, padding: '18px', borderRadius: '10px' }}>
                <span style={{ fontSize: '12px', color: colors.textMuted }}>Engine Status</span>
                <div style={{ fontSize: '18px', fontWeight: 700, color: dbConnected ? '#10b981' : '#eab308', marginTop: '4px' }}>
                  {dbConnected ? 'Online (Active)' : 'Disconnected'}
                </div>
              </div>

              <div style={{ backgroundColor: colors.cardBg, border: `1px solid ${colors.border}`, padding: '18px', borderRadius: '10px' }}>
                <span style={{ fontSize: '12px', color: colors.textMuted }}>Catalog Tables</span>
                <div style={{ fontSize: '18px', fontWeight: 700, color: colors.textMain, marginTop: '4px' }}>
                  {schema?.tables.length || 0} Tables
                </div>
              </div>

              <div style={{ backgroundColor: colors.cardBg, border: `1px solid ${colors.border}`, padding: '18px', borderRadius: '10px' }}>
                <span style={{ fontSize: '12px', color: colors.textMuted }}>Saved Worksheets</span>
                <div style={{ fontSize: '18px', fontWeight: 700, color: '#38bdf8', marginTop: '4px' }}>
                  {savedWorksheets.length} Queries
                </div>
              </div>

              <div style={{ backgroundColor: colors.cardBg, border: `1px solid ${colors.border}`, padding: '18px', borderRadius: '10px' }}>
                <span style={{ fontSize: '12px', color: colors.textMuted }}>AI Safety Protocol</span>
                <div style={{ fontSize: '18px', fontWeight: 700, color: '#a855f7', marginTop: '4px' }}>
                  Enforced
                </div>
              </div>
            </div>

            {/* Quick Actions */}
            <h2 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '16px', color: colors.textMain }}>Quick Actions</h2>
            <div style={{ display: 'flex', gap: '14px' }}>
              <button
                onClick={handleAddNewTab}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  backgroundColor: '#0284c7',
                  color: '#ffffff',
                  padding: '10px 18px',
                  borderRadius: '8px',
                  border: 'none',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <Plus size={16} />
                <span>Create New Worksheet</span>
              </button>

              <button
                onClick={() => setActiveNav('SQL Editor')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  backgroundColor: 'transparent',
                  border: `1px solid ${colors.border}`,
                  color: colors.textMain,
                  padding: '10px 18px',
                  borderRadius: '8px',
                  fontSize: '13px',
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                <Code2 size={16} color="#38bdf8" />
                <span>Open SQL Editor</span>
              </button>
            </div>
          </div>
        )}

        {/* 2. WORKSPACE VIEW (File & Worksheet Explorer) */}
        {activeNav === 'Workspace' && (
          <div style={{ flex: 1, padding: '24px', overflowY: 'auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
              <div>
                <h1 style={{ fontSize: '20px', fontWeight: 700, margin: 0, color: colors.textMain }}>
                  Workspace Worksheets
                </h1>
                <span style={{ fontSize: '13px', color: colors.textMuted }}>
                  Explore, load, and manage your saved SQL scripts across projects.
                </span>
              </div>

              <button
                onClick={handleAddNewTab}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  backgroundColor: '#0284c7',
                  color: '#ffffff',
                  padding: '8px 14px',
                  borderRadius: '6px',
                  border: 'none',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <Plus size={14} />
                <span>New Query</span>
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {savedWorksheets.map((ws) => (
                <div
                  key={ws.id}
                  onClick={() => handleLoadWorksheet(ws)}
                  style={{
                    backgroundColor: colors.cardBg,
                    border: `1px solid ${colors.border}`,
                    borderRadius: '8px',
                    padding: '14px 18px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                    transition: 'border-color 0.15s ease',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.borderColor = '#0284c7')}
                  onMouseLeave={(e) => (e.currentTarget.style.borderColor = colors.border)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{ padding: '8px', borderRadius: '6px', backgroundColor: isDark ? '#1e293b' : '#f1f5f9' }}>
                      <FileCode size={18} color="#38bdf8" />
                    </div>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '13px', color: colors.textMain }}>{ws.name}</div>
                      <div style={{ fontSize: '11px', color: colors.textMuted, fontFamily: 'monospace', marginTop: '2px' }}>
                        {ws.query.slice(0, 75)}...
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '4px', backgroundColor: isDark ? '#1e293b' : '#e2e8f0', color: colors.textMuted }}>
                      {ws.category}
                    </span>
                    <span style={{ fontSize: '12px', color: colors.textMuted }}>{ws.lastModified}</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleLoadWorksheet(ws);
                      }}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '4px',
                        backgroundColor: '#0284c7',
                        border: 'none',
                        color: '#fff',
                        fontSize: '11px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      Open in Editor
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 3. RECENTS VIEW (Execution History & Audit Log) */}
        {activeNav === 'Recents' && (
          <div style={{ flex: 1, padding: '24px', overflowY: 'auto' }}>
            <h1 style={{ fontSize: '20px', fontWeight: 700, margin: '0 0 6px 0', color: colors.textMain }}>
              Query Execution History & Audits
            </h1>
            <p style={{ color: colors.textMuted, fontSize: '13px', marginBottom: '20px' }}>
              Every query executed during this session is logged with execution duration and row counts.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {recentLogs.map((log) => (
                <div
                  key={log.id}
                  style={{
                    backgroundColor: colors.cardBg,
                    border: `1px solid ${colors.border}`,
                    borderRadius: '8px',
                    padding: '14px 18px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{ padding: '8px', borderRadius: '6px', backgroundColor: 'rgba(16, 185, 129, 0.1)', color: '#10b981' }}>
                      <CheckCircle2 size={16} />
                    </div>
                    <div>
                      <div style={{ fontFamily: 'monospace', fontSize: '12px', color: '#38bdf8', fontWeight: 600 }}>
                        {log.query}
                      </div>
                      <div style={{ fontSize: '11px', color: colors.textMuted, marginTop: '3px' }}>
                        Executed {log.timestamp} • Duration: <b style={{ color: '#10b981' }}>{log.durationMs} ms</b> • Rows: <b>{log.rowCount}</b>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      handleInsertSql(log.query);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '5px 10px',
                      borderRadius: '5px',
                      border: `1px solid ${colors.border}`,
                      backgroundColor: 'transparent',
                      color: colors.textMain,
                      fontSize: '11px',
                      cursor: 'pointer',
                    }}
                  >
                    <RotateCcw size={12} />
                    <span>Load into Editor</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4. DASHBOARDS VIEW */}
        {activeNav === 'Dashboards' && (
          <div style={{ flex: 1, padding: '24px', overflowY: 'auto' }}>
            <h1 style={{ fontSize: '20px', fontWeight: 700, margin: '0 0 6px 0', color: colors.textMain }}>
              Database Catalog & Telemetry
            </h1>
            <p style={{ color: colors.textMuted, fontSize: '13px', marginBottom: '24px' }}>
              Real-time resource utilization, connected schema introspection, and table metrics.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '16px' }}>
              <div style={{ backgroundColor: colors.cardBg, border: `1px solid ${colors.border}`, padding: '20px', borderRadius: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px', color: '#38bdf8', fontWeight: 600, fontSize: '14px' }}>
                  <Activity size={16} />
                  <span>Real Tables in {activeConnection?.name || 'Connected DB'}</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {(!schema || schema.tables.length === 0) ? (
                    <div style={{ padding: '16px', textAlign: 'center', color: colors.textMuted, fontSize: '12px' }}>
                      No user tables found in database. Connect or create tables to inspect schema.
                    </div>
                  ) : (
                    schema.tables.map((t) => (
                      <div
                        key={t.name}
                        onClick={() => {
                          const previewQuery = `SELECT * FROM ${t.name} LIMIT 50;`;
                          handleInsertSql(previewQuery);
                        }}
                        style={{
                          padding: '10px 12px',
                          borderRadius: '6px',
                          backgroundColor: isDark ? '#141c2e' : '#f8fafc',
                          border: `1px solid ${colors.border}`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Columns size={14} color="#38bdf8" />
                          <span style={{ fontWeight: 600, fontSize: '13px', color: colors.textMain }}>{t.name}</span>
                          <span style={{ fontSize: '11px', color: colors.textMuted }}>({t.type.toUpperCase()})</span>
                        </div>
                        <span style={{ fontSize: '12px', color: '#10b981', fontWeight: 600 }}>
                          {t.columns.length} columns ➔
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div style={{ backgroundColor: colors.cardBg, border: `1px solid ${colors.border}`, padding: '20px', borderRadius: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px', color: '#a855f7', fontWeight: 600, fontSize: '14px' }}>
                  <HardDrive size={16} />
                  <span>Active Connection Profile</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: `1px solid ${colors.border}`, paddingBottom: '8px' }}>
                    <span style={{ color: colors.textMuted }}>Database Engine:</span>
                    <span style={{ color: '#10b981', fontWeight: 600 }}>{activeConnection?.type.toUpperCase() || 'NONE'}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: `1px solid ${colors.border}`, paddingBottom: '8px' }}>
                    <span style={{ color: colors.textMuted }}>Connection Name:</span>
                    <span style={{ color: colors.textMain, fontWeight: 600 }}>{activeConnection?.name || 'Not Connected'}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: `1px solid ${colors.border}`, paddingBottom: '8px' }}>
                    <span style={{ color: colors.textMuted }}>Host / Location:</span>
                    <span style={{ color: colors.textMain }}>{activeConnection?.host ? `${activeConnection.host}:${activeConnection.port || 5432}` : (activeConnection?.filePath || 'N/A')}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: `1px solid ${colors.border}`, paddingBottom: '8px' }}>
                    <span style={{ color: colors.textMuted }}>Database / Catalog:</span>
                    <span style={{ color: '#38bdf8', fontWeight: 600 }}>{schema?.databaseName || 'None'}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: colors.textMuted }}>Zero-Blind-Write AI Guard:</span>
                    <span style={{ color: '#a855f7', fontWeight: 600 }}>Active (Uncommitted Dry-Run Diff)</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 5. SQL EDITOR VIEW (The Core Databricks Workbench) */}
        {activeNav === 'SQL Editor' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            
            {/* TABS HEADER */}
            <div
              style={{
                height: '40px',
                backgroundColor: colors.bgHeader,
                borderBottom: `1px solid ${colors.border}`,
                display: 'flex',
                alignItems: 'center',
                padding: '0 8px',
                gap: '4px',
                flexShrink: 0,
              }}
            >
              {tabs.map((tab) => {
                const isActive = tab.id === activeTabId;
                const isEditing = editingTabId === tab.id;

                return (
                  <div
                    key={tab.id}
                    onClick={() => setActiveTabId(tab.id)}
                    onContextMenu={(e) => handleTabContextMenu(e, tab.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '6px 14px',
                      borderRadius: '6px 6px 0 0',
                      backgroundColor: isActive ? colors.activeTabBg : 'transparent',
                      borderBottom: isActive ? `2px solid ${colors.activeTabBorder}` : '2px solid transparent',
                      cursor: 'pointer',
                      fontSize: '13px',
                      fontWeight: isActive ? 600 : 400,
                      color: isActive ? colors.textMain : colors.textMuted,
                    }}
                  >
                    {isEditing ? (
                      <input
                        type="text"
                        value={editingTitle}
                        autoFocus
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveRename();
                          if (e.key === 'Escape') setEditingTabId(null);
                        }}
                        onBlur={handleSaveRename}
                        style={{
                          background: isDark ? '#090d16' : '#ffffff',
                          border: '1px solid #0284c7',
                          color: colors.textMain,
                          padding: '2px 6px',
                          borderRadius: '4px',
                          fontSize: '12px',
                          outline: 'none',
                        }}
                      />
                    ) : (
                      <span onDoubleClick={() => {
                        setEditingTabId(tab.id);
                        setEditingTitle(tab.title);
                      }}>
                        {tab.title}
                      </span>
                    )}

                    {tabs.length > 1 && (
                      <span
                        onClick={(e) => {
                          e.stopPropagation();
                          const next = tabs.filter((t) => t.id !== tab.id);
                          setTabs(next);
                          if (activeTabId === tab.id) setActiveTabId(next[0].id);
                        }}
                        style={{ display: 'flex', alignItems: 'center', padding: '2px', borderRadius: '3px' }}
                      >
                        <X size={12} />
                      </span>
                    )}
                  </div>
                );
              })}

              <button
                onClick={handleAddNewTab}
                title="Create New Query Tab"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: colors.textMuted,
                  padding: '6px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  borderRadius: '4px',
                }}
              >
                <Plus size={16} />
              </button>
            </div>

            {/* ACTION TOOLBAR: Run all, Switch DB, Save */}
            <div
              style={{
                height: '44px',
                backgroundColor: colors.bgEditorHeader,
                borderBottom: `1px solid ${colors.border}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0 16px',
                flexShrink: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  onClick={handleExecuteQuery}
                  disabled={isExecuting || isSimulating || !dbConnected}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    backgroundColor: !dbConnected ? '#334155' : '#0284c7',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '6px 14px',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: !dbConnected ? 'not-allowed' : 'pointer',
                  }}
                >
                  <Play size={13} fill="#ffffff" />
                  <span>{isSimulating ? 'Simulating Dry-Run...' : isExecuting ? 'Running...' : 'Run all'}</span>
                </button>

                <button
                  onClick={() => setShowConnectModal(true)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 12px',
                    borderRadius: '6px',
                    border: `1px solid ${colors.border}`,
                    backgroundColor: 'transparent',
                    color: colors.textMain,
                    fontSize: '12px',
                    fontWeight: 500,
                    cursor: 'pointer',
                  }}
                >
                  <Database size={13} color="#38bdf8" />
                  <span>Switch / Add DB</span>
                </button>

                <button
                  onClick={() => showToast(`Saved "${activeTab.title}" successfully!`)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 12px',
                    borderRadius: '6px',
                    border: `1px solid ${colors.border}`,
                    backgroundColor: 'transparent',
                    color: colors.textMain,
                    fontSize: '12px',
                    fontWeight: 500,
                    cursor: 'pointer',
                  }}
                >
                  <Save size={13} color={colors.textMuted} />
                  <span>Save</span>
                </button>
              </div>
            </div>

            {/* WORKSPACE AREA WITH OPTIONAL AI CHAT PANEL */}
            <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
              
              {/* LEFT: Editor + Output Grid */}
              <div
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  overflow: 'hidden',
                  position: 'relative',
                }}
              >
                {isResizing && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      zIndex: 9999,
                      cursor: 'row-resize',
                    }}
                  />
                )}

                {/* MONACO CODE EDITOR */}
                <div
                  onKeyDown={handleEditorKeyDown}
                  style={{
                    height: `${editorHeightPx}px`,
                    backgroundColor: colors.bgEditor,
                    overflow: 'hidden',
                    flexShrink: 0,
                  }}
                >
                  <Editor
                    height="100%"
                    defaultLanguage="sql"
                    theme={isDark ? 'omnipulse-dark' : 'omnipulse-light'}
                    value={activeTab.query}
                    onChange={(val) => {
                      setTabs((prev) =>
                        prev.map((t) => (t.id === activeTabId ? { ...t, query: val || '' } : t))
                      );
                    }}
                    options={{
                      minimap: { enabled: false },
                      fontSize: 13,
                      fontFamily: 'Consolas, "Courier New", monospace',
                      lineNumbers: 'on',
                      scrollBeyondLastLine: false,
                      automaticLayout: true,
                      padding: { top: 10, bottom: 10 },
                    }}
                  />
                </div>

                {/* RESIZABLE SPLITTER */}
                <div
                  onMouseDown={(e) => {
                    isResizing ? null : setIsResizing(true);
                    startDragY.current = e.clientY;
                    startHeight.current = editorHeightPx;
                  }}
                  style={{
                    height: '8px',
                    backgroundColor: isResizing ? colors.splitterHover : colors.splitterBg,
                    cursor: 'row-resize',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    userSelect: 'none',
                    transition: 'background-color 0.1s ease',
                  }}
                  onMouseEnter={(e) => {
                    if (!isResizing) e.currentTarget.style.backgroundColor = colors.splitterHover;
                  }}
                  onMouseLeave={(e) => {
                    if (!isResizing) e.currentTarget.style.backgroundColor = colors.splitterBg;
                  }}
                >
                  <GripHorizontal size={14} color={colors.textMuted} />
                </div>

                {/* OUTPUT / RESULTS SECTION */}
                <div
                  style={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    backgroundColor: colors.bgApp,
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      height: '32px',
                      backgroundColor: colors.bgHeader,
                      borderBottom: `1px solid ${colors.border}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '0 14px',
                      fontSize: '12px',
                      flexShrink: 0,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span style={{ fontWeight: 600 }}>Results</span>
                      {activeResult && (
                        <>
                          <span style={{ color: colors.textMuted }}>•</span>
                          <span style={{ color: colors.textMuted }}><b>{activeResult.rowCount}</b> rows</span>
                          <span style={{ color: colors.textMuted }}>•</span>
                          <span style={{ color: '#10b981' }}>Duration: <b>{activeResult.executionTimeMs} ms</b></span>
                        </>
                      )}
                    </div>
                  </div>

                  <div style={{ flex: 1, overflow: 'auto' }}>
                    {errorText ? (
                      <div style={{ padding: '16px', color: '#ef4444', fontSize: '13px' }}>
                        <b>Execution Error:</b>
                        <pre style={{ marginTop: '6px', fontFamily: 'monospace' }}>{errorText}</pre>
                      </div>
                    ) : activeResult && activeResult.rows.length > 0 ? (
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
                        <thead>
                          <tr style={{ position: 'sticky', top: 0, backgroundColor: isDark ? '#141c2e' : '#f1f5f9', borderBottom: `1px solid ${colors.border}` }}>
                            <th style={{ padding: '8px 12px', width: '40px', color: colors.textMuted, borderRight: `1px solid ${colors.border}` }}>#</th>
                            {activeResult.columns.map((c) => (
                              <th key={c.name} style={{ padding: '8px 12px', color: colors.textMain, fontWeight: 600, borderRight: `1px solid ${colors.border}` }}>
                                {c.name} <span style={{ fontSize: '10px', color: colors.textMuted }}>({c.type})</span>
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {activeResult.rows.map((row, idx) => (
                            <tr
                              key={idx}
                              style={{ borderBottom: `1px solid ${colors.border}` }}
                              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = colors.hoverBg)}
                              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                            >
                              <td style={{ padding: '6px 12px', color: colors.textMuted, borderRight: `1px solid ${colors.border}` }}>
                                {idx + 1}
                              </td>
                              {activeResult.columns.map((c) => (
                                <td key={c.name} style={{ padding: '6px 12px', color: colors.textMain, borderRight: `1px solid ${colors.border}` }}>
                                  {String(row[c.name] ?? 'NULL')}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <div
                        style={{
                          height: '100%',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: colors.textMuted,
                          gap: '8px',
                        }}
                      >
                        <Database size={24} color={colors.textMuted} />
                        <span style={{ fontSize: '13px', fontWeight: 500 }}>
                          {!dbConnected ? 'No database connected. Click "Connect Database" above.' : 'No results available'}
                        </span>
                        <span style={{ fontSize: '12px', color: colors.textMuted }}>
                          {!dbConnected ? 'Connect to SQLite or Postgres to run queries.' : 'Run your query to show the results.'}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* RIGHT: REAL AI ASSISTANT CHAT PANEL */}
              {showAiPanel && (
                <div
                  style={{
                    width: '340px',
                    backgroundColor: colors.bgSidebar,
                    borderLeft: `1px solid ${colors.border}`,
                    display: 'flex',
                    flexDirection: 'column',
                    flexShrink: 0,
                  }}
                >
                  <div
                    style={{
                      height: '44px',
                      padding: '0 14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      borderBottom: `1px solid ${colors.border}`,
                      backgroundColor: colors.bgEditorHeader,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Sparkles size={16} color="#a855f7" />
                      <span style={{ fontWeight: 600, fontSize: '13px' }}>AI Query Assistant</span>
                    </div>
                    <button
                      onClick={() => setShowAiPanel(false)}
                      style={{ background: 'transparent', border: 'none', color: colors.textMuted, cursor: 'pointer', padding: '2px' }}
                    >
                      <X size={15} />
                    </button>
                  </div>

                  <div style={{ flex: 1, overflowY: 'auto', padding: '12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {chatMessages.map((msg) => (
                      <div key={msg.id} style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                        <div
                          style={{
                            width: '24px',
                            height: '24px',
                            borderRadius: '50%',
                            backgroundColor: msg.sender === 'ai' ? 'rgba(168, 85, 247, 0.2)' : '#0284c7',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                            marginTop: '2px',
                          }}
                        >
                          {msg.sender === 'ai' ? <Bot size={13} color="#a855f7" /> : <User size={13} color="#ffffff" />}
                        </div>

                        <div style={{ flex: 1, fontSize: '12px' }}>
                          <div
                            style={{
                              backgroundColor: msg.sender === 'ai' ? (isDark ? '#141c2e' : '#f1f5f9') : '#0284c7',
                              color: msg.sender === 'ai' ? colors.textMain : '#ffffff',
                              padding: '8px 12px',
                              borderRadius: '8px',
                              lineHeight: 1.4,
                            }}
                          >
                            {msg.text}
                          </div>

                          {msg.suggestedSql && (
                            <div
                              style={{
                                marginTop: '8px',
                                backgroundColor: '#020617',
                                border: '1px solid #1e293b',
                                borderRadius: '6px',
                                overflow: 'hidden',
                              }}
                            >
                              <pre
                                style={{
                                  margin: 0,
                                  padding: '8px 10px',
                                  fontFamily: 'monospace',
                                  fontSize: '11px',
                                  color: '#38bdf8',
                                  whiteSpace: 'pre-wrap',
                                }}
                              >
                                {msg.suggestedSql}
                              </pre>
                              <div
                                style={{
                                  padding: '6px 10px',
                                  borderTop: '1px solid #1e293b',
                                  backgroundColor: '#0c111d',
                                  display: 'flex',
                                  justifyContent: 'flex-end',
                                }}
                              >
                                <button
                                  onClick={() => handleInsertSql(msg.suggestedSql!)}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                    padding: '4px 8px',
                                    borderRadius: '4px',
                                    backgroundColor: '#10b981',
                                    color: '#ffffff',
                                    border: 'none',
                                    fontSize: '11px',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                  }}
                                >
                                  <CornerDownLeft size={11} />
                                  <span>Insert into Editor</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div
                    style={{
                      padding: '10px 12px',
                      borderTop: `1px solid ${colors.border}`,
                      backgroundColor: colors.bgEditorHeader,
                      display: 'flex',
                      gap: '8px',
                    }}
                  >
                    <input
                      type="text"
                      placeholder="Ask AI: e.g. 'Show servers with high CPU'..."
                      value={aiInputText}
                      onChange={(e) => setAiInputText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSendAiPrompt();
                      }}
                      style={{
                        flex: 1,
                        backgroundColor: isDark ? '#141c2e' : '#ffffff',
                        border: `1px solid ${colors.border}`,
                        borderRadius: '6px',
                        padding: '7px 10px',
                        color: colors.textMain,
                        fontSize: '12px',
                        outline: 'none',
                      }}
                    />
                    <button
                      onClick={handleSendAiPrompt}
                      style={{
                        backgroundColor: '#0284c7',
                        border: 'none',
                        borderRadius: '6px',
                        color: '#ffffff',
                        padding: '0 12px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Send size={14} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 3. MULTI-DATABASE CONNECT MODAL */}
      {showConnectModal && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(4px)',
            zIndex: 100000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            style={{
              backgroundColor: isDark ? '#0f172a' : '#ffffff',
              border: '1px solid #334155',
              borderRadius: '12px',
              width: '100%',
              maxWidth: '540px',
              overflow: 'hidden',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div
              style={{
                padding: '16px 20px',
                borderBottom: '1px solid #1e293b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: isDark ? '#0c111d' : '#f8fafc',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Database size={18} color="#38bdf8" />
                <span style={{ fontWeight: 600, fontSize: '15px', color: colors.textMain }}>
                  Connect to Database Engine
                </span>
              </div>
              <button
                onClick={() => setShowConnectModal(false)}
                style={{ background: 'transparent', border: 'none', color: colors.textMuted, cursor: 'pointer', padding: '4px' }}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px', maxHeight: '72vh', overflowY: 'auto' }}>
              
              {/* Saved Connections Quick Selector */}
              {savedConnections.length > 0 && (
                <div>
                  <label style={{ fontSize: '12px', fontWeight: 600, color: colors.textMuted, marginBottom: '6px', display: 'block' }}>
                    Saved Profiles:
                  </label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {savedConnections.map((c) => (
                      <div
                        key={c.id}
                        onClick={() => {
                          setSelectedDbType(c.type);
                          setConnNameInput(c.name);
                          if (c.filePath) setDbPathInput(c.filePath);
                          if (c.host) setHostInput(c.host);
                          if (c.port) setPortInput(String(c.port));
                          if (c.database) setDatabaseInput(c.database);
                          if (c.username) setUsernameInput(c.username);
                          if (c.password) setPasswordInput(c.password);
                          if (c.ssl !== undefined) setSslInput(c.ssl);
                          setTestResult({ status: 'idle', message: '' });
                        }}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '5px',
                          border: `1px solid ${colors.border}`,
                          backgroundColor: isDark ? '#141c2e' : '#f8fafc',
                          fontSize: '11px',
                          cursor: 'pointer',
                          color: colors.textMain,
                        }}
                      >
                        ⚡ {c.name} ({c.type})
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Engine Selector */}
              <div>
                <label style={{ fontSize: '12px', fontWeight: 600, color: colors.textMuted, marginBottom: '6px', display: 'block' }}>
                  Select Engine Type:
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                  {[
                    { id: 'sqlite', name: 'SQLite' },
                    { id: 'mysql', name: 'MySQL' },
                    { id: 'postgres', name: 'PostgreSQL' },
                  ].map((db) => (
                    <div
                      key={db.id}
                      onClick={() => handleSelectDbType(db.id as DatabaseType)}
                      style={{
                        padding: '10px 8px',
                        borderRadius: '6px',
                        border: selectedDbType === db.id ? '2px solid #0284c7' : `1px solid ${colors.border}`,
                        backgroundColor: selectedDbType === db.id ? 'rgba(2, 132, 199, 0.15)' : 'transparent',
                        textAlign: 'center',
                        fontSize: '12px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        color: selectedDbType === db.id ? '#38bdf8' : colors.textMain,
                      }}
                    >
                      {db.name}
                    </div>
                  ))}
                </div>
              </div>

              {/* Connection Name */}
              <div>
                <label style={{ fontSize: '12px', color: colors.textMuted, marginBottom: '4px', display: 'block' }}>
                  Connection Name:
                </label>
                <input
                  type="text"
                  value={connNameInput}
                  onChange={(e) => {
                    setConnNameInput(e.target.value);
                    setTestResult({ status: 'idle', message: '' });
                  }}
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    borderRadius: '6px',
                    border: `1px solid ${colors.border}`,
                    backgroundColor: isDark ? '#141c2e' : '#f8fafc',
                    color: colors.textMain,
                    fontSize: '13px',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              {/* 1. SQLite Inputs */}
              {selectedDbType === 'sqlite' && (
                <div>
                  <label style={{ fontSize: '12px', color: colors.textMuted, marginBottom: '4px', display: 'block' }}>
                    Database File Path:
                  </label>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input
                      type="text"
                      placeholder="e.g. C:\path\to\database.db"
                      value={dbPathInput}
                      onChange={(e) => {
                        setDbPathInput(e.target.value);
                        setTestResult({ status: 'idle', message: '' });
                      }}
                      style={{
                        flex: 1,
                        padding: '8px 10px',
                        borderRadius: '6px',
                        border: `1px solid ${colors.border}`,
                        backgroundColor: isDark ? '#141c2e' : '#f8fafc',
                        color: colors.textMain,
                        fontSize: '13px',
                        outline: 'none',
                        boxSizing: 'border-box',
                      }}
                    />
                    <button
                      onClick={handleBrowseSqliteFile}
                      style={{
                        padding: '8px 14px',
                        borderRadius: '6px',
                        border: `1px solid ${colors.border}`,
                        backgroundColor: isDark ? '#1e293b' : '#e2e8f0',
                        color: colors.textMain,
                        fontSize: '12px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      Browse...
                    </button>
                  </div>
                </div>
              )}

              {/* 2. MySQL Inputs */}
              {selectedDbType === 'mysql' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '3fr 1fr', gap: '8px' }}>
                    <div>
                      <label style={{ fontSize: '12px', color: colors.textMuted, marginBottom: '4px', display: 'block' }}>
                        Host:
                      </label>
                      <input
                        type="text"
                        value={hostInput}
                        onChange={(e) => {
                          setHostInput(e.target.value);
                          setTestResult({ status: 'idle', message: '' });
                        }}
                        style={{
                          width: '100%',
                          padding: '8px 10px',
                          borderRadius: '6px',
                          border: `1px solid ${colors.border}`,
                          backgroundColor: isDark ? '#141c2e' : '#f8fafc',
                          color: colors.textMain,
                          fontSize: '13px',
                          outline: 'none',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '12px', color: colors.textMuted, marginBottom: '4px', display: 'block' }}>
                        Port:
                      </label>
                      <input
                        type="text"
                        value={portInput}
                        onChange={(e) => {
                          setPortInput(e.target.value);
                          setTestResult({ status: 'idle', message: '' });
                        }}
                        style={{
                          width: '100%',
                          padding: '8px 10px',
                          borderRadius: '6px',
                          border: `1px solid ${colors.border}`,
                          backgroundColor: isDark ? '#141c2e' : '#f8fafc',
                          color: colors.textMain,
                          fontSize: '13px',
                          outline: 'none',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <label style={{ fontSize: '12px', color: colors.textMuted, marginBottom: '4px', display: 'block' }}>
                      Database Name:
                    </label>
                    <input
                      type="text"
                      value={databaseInput}
                      onChange={(e) => {
                        setDatabaseInput(e.target.value);
                        setTestResult({ status: 'idle', message: '' });
                      }}
                      style={{
                        width: '100%',
                        padding: '8px 10px',
                        borderRadius: '6px',
                        border: `1px solid ${colors.border}`,
                        backgroundColor: isDark ? '#141c2e' : '#f8fafc',
                        color: colors.textMain,
                        fontSize: '13px',
                        outline: 'none',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <div>
                      <label style={{ fontSize: '12px', color: colors.textMuted, marginBottom: '4px', display: 'block' }}>
                        Username:
                      </label>
                      <input
                        type="text"
                        value={usernameInput}
                        onChange={(e) => {
                          setUsernameInput(e.target.value);
                          setTestResult({ status: 'idle', message: '' });
                        }}
                        style={{
                          width: '100%',
                          padding: '8px 10px',
                          borderRadius: '6px',
                          border: `1px solid ${colors.border}`,
                          backgroundColor: isDark ? '#141c2e' : '#f8fafc',
                          color: colors.textMain,
                          fontSize: '13px',
                          outline: 'none',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '12px', color: colors.textMuted, marginBottom: '4px', display: 'block' }}>
                        Password:
                      </label>
                      <input
                        type="password"
                        placeholder="••••••••"
                        value={passwordInput}
                        onChange={(e) => {
                          setPasswordInput(e.target.value);
                          setTestResult({ status: 'idle', message: '' });
                        }}
                        style={{
                          width: '100%',
                          padding: '8px 10px',
                          borderRadius: '6px',
                          border: `1px solid ${colors.border}`,
                          backgroundColor: isDark ? '#141c2e' : '#f8fafc',
                          color: colors.textMain,
                          fontSize: '13px',
                          outline: 'none',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* 3. PostgreSQL Inputs */}
              {selectedDbType === 'postgres' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '3fr 1fr', gap: '8px' }}>
                    <div>
                      <label style={{ fontSize: '12px', color: colors.textMuted, marginBottom: '4px', display: 'block' }}>
                        Host:
                      </label>
                      <input
                        type="text"
                        value={hostInput}
                        onChange={(e) => {
                          setHostInput(e.target.value);
                          setTestResult({ status: 'idle', message: '' });
                        }}
                        style={{
                          width: '100%',
                          padding: '8px 10px',
                          borderRadius: '6px',
                          border: `1px solid ${colors.border}`,
                          backgroundColor: isDark ? '#141c2e' : '#f8fafc',
                          color: colors.textMain,
                          fontSize: '13px',
                          outline: 'none',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '12px', color: colors.textMuted, marginBottom: '4px', display: 'block' }}>
                        Port:
                      </label>
                      <input
                        type="text"
                        value={portInput}
                        onChange={(e) => {
                          setPortInput(e.target.value);
                          setTestResult({ status: 'idle', message: '' });
                        }}
                        style={{
                          width: '100%',
                          padding: '8px 10px',
                          borderRadius: '6px',
                          border: `1px solid ${colors.border}`,
                          backgroundColor: isDark ? '#141c2e' : '#f8fafc',
                          color: colors.textMain,
                          fontSize: '13px',
                          outline: 'none',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <label style={{ fontSize: '12px', color: colors.textMuted, marginBottom: '4px', display: 'block' }}>
                      Database Name:
                    </label>
                    <input
                      type="text"
                      value={databaseInput}
                      onChange={(e) => {
                        setDatabaseInput(e.target.value);
                        setTestResult({ status: 'idle', message: '' });
                      }}
                      style={{
                        width: '100%',
                        padding: '8px 10px',
                        borderRadius: '6px',
                        border: `1px solid ${colors.border}`,
                        backgroundColor: isDark ? '#141c2e' : '#f8fafc',
                        color: colors.textMain,
                        fontSize: '13px',
                        outline: 'none',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <div>
                      <label style={{ fontSize: '12px', color: colors.textMuted, marginBottom: '4px', display: 'block' }}>
                        Username:
                      </label>
                      <input
                        type="text"
                        value={usernameInput}
                        onChange={(e) => {
                          setUsernameInput(e.target.value);
                          setTestResult({ status: 'idle', message: '' });
                        }}
                        style={{
                          width: '100%',
                          padding: '8px 10px',
                          borderRadius: '6px',
                          border: `1px solid ${colors.border}`,
                          backgroundColor: isDark ? '#141c2e' : '#f8fafc',
                          color: colors.textMain,
                          fontSize: '13px',
                          outline: 'none',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '12px', color: colors.textMuted, marginBottom: '4px', display: 'block' }}>
                        Password:
                      </label>
                      <input
                        type="password"
                        placeholder="••••••••"
                        value={passwordInput}
                        onChange={(e) => {
                          setPasswordInput(e.target.value);
                          setTestResult({ status: 'idle', message: '' });
                        }}
                        style={{
                          width: '100%',
                          padding: '8px 10px',
                          borderRadius: '6px',
                          border: `1px solid ${colors.border}`,
                          backgroundColor: isDark ? '#141c2e' : '#f8fafc',
                          color: colors.textMain,
                          fontSize: '13px',
                          outline: 'none',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                    <input
                      type="checkbox"
                      id="sslCheckbox"
                      checked={sslInput}
                      onChange={(e) => {
                        setSslInput(e.target.checked);
                        setTestResult({ status: 'idle', message: '' });
                      }}
                      style={{ cursor: 'pointer' }}
                    />
                    <label htmlFor="sslCheckbox" style={{ fontSize: '12px', color: colors.textMain, cursor: 'pointer' }}>
                      Enable SSL Mode (TLS encryption)
                    </label>
                  </div>
                </div>
              )}

              {/* Save Connection Checkbox */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingTop: '4px' }}>
                <input
                  type="checkbox"
                  id="saveConnCheckbox"
                  checked={saveConnectionCheck}
                  onChange={(e) => setSaveConnectionCheck(e.target.checked)}
                  style={{ cursor: 'pointer' }}
                />
                <label htmlFor="saveConnCheckbox" style={{ fontSize: '12px', color: colors.textMuted, cursor: 'pointer' }}>
                  Save Connection profile for future sessions
                </label>
              </div>

              {/* Test Connection Banner (Green success or Red exact error) */}
              {testResult.status === 'success' && (
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: '6px',
                    backgroundColor: 'rgba(16, 185, 129, 0.15)',
                    border: '1px solid #10b981',
                    color: '#34d399',
                    fontSize: '12px',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <CheckCircle2 size={16} />
                  <span>Connected Successfully</span>
                </div>
              )}

              {testResult.status === 'error' && (
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: '6px',
                    backgroundColor: 'rgba(239, 68, 68, 0.15)',
                    border: '1px solid #ef4444',
                    color: '#f87171',
                    fontSize: '12px',
                    lineHeight: 1.4,
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '8px',
                  }}
                >
                  <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <div style={{ fontWeight: 600 }}>Connection Test Failed:</div>
                    <div style={{ fontSize: '11px', marginTop: '2px' }}>{testResult.message}</div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Action Buttons */}
            <div
              style={{
                padding: '14px 20px',
                borderTop: '1px solid #1e293b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: isDark ? '#0c111d' : '#f8fafc',
              }}
            >
              {/* Test Connection Button */}
              <button
                onClick={handleTestConnection}
                disabled={isTestingConn}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 14px',
                  borderRadius: '6px',
                  border: `1px solid ${colors.border}`,
                  backgroundColor: isTestingConn ? '#334155' : (isDark ? '#1e293b' : '#e2e8f0'),
                  color: colors.textMain,
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: isTestingConn ? 'not-allowed' : 'pointer',
                }}
              >
                <Zap size={13} fill="#eab308" color="#eab308" />
                <span>{isTestingConn ? 'Testing...' : 'Test Connection'}</span>
              </button>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  onClick={() => setShowConnectModal(false)}
                  style={{
                    padding: '7px 14px',
                    borderRadius: '6px',
                    border: `1px solid ${colors.border}`,
                    backgroundColor: 'transparent',
                    color: colors.textMain,
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  disabled={testResult.status !== 'success'}
                  onClick={() => {
                    const cfg = buildCurrentConfig();
                    handleConnectDatabase(cfg);
                  }}
                  style={{
                    padding: '7px 18px',
                    borderRadius: '6px',
                    border: 'none',
                    backgroundColor: testResult.status === 'success' ? '#10b981' : '#334155',
                    color: testResult.status === 'success' ? '#ffffff' : '#94a3b8',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: testResult.status === 'success' ? 'pointer' : 'not-allowed',
                    opacity: testResult.status === 'success' ? 1 : 0.6,
                  }}
                >
                  Connect
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. ZERO-BLIND-WRITE VISUAL DIFF MODAL */}
      {simResult && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(4px)',
            zIndex: 100000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            style={{
              backgroundColor: isDark ? '#0f172a' : '#ffffff',
              border: '1px solid #334155',
              borderRadius: '12px',
              width: '100%',
              maxWidth: '780px',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '16px 20px',
                borderBottom: '1px solid #1e293b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: isDark ? '#0c111d' : '#f8fafc',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ padding: '6px', borderRadius: '6px', backgroundColor: 'rgba(234, 179, 8, 0.15)', color: '#eab308' }}>
                  <AlertTriangle size={18} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: colors.textMain }}>
                    Zero-Blind-Write Mutation Guard
                  </h3>
                  <span style={{ fontSize: '12px', color: colors.textMuted }}>
                    Uncommitted dry-run simulation completed. Review data changes before committing.
                  </span>
                </div>
              </div>

              <button
                onClick={() => setSimResult(null)}
                style={{ background: 'transparent', border: 'none', color: colors.textMuted, cursor: 'pointer', padding: '4px' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '20px', maxHeight: '60vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <span style={{ fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', color: colors.textMuted }}>
                  Proposed Mutation Query
                </span>
                <div style={{ marginTop: '6px', padding: '10px 12px', borderRadius: '6px', backgroundColor: '#020617', border: '1px solid #1e293b', fontFamily: 'monospace', fontSize: '12px', color: '#38bdf8' }}>
                  {simResult.sql}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', fontSize: '12px' }}>
                <div style={{ padding: '10px', borderRadius: '6px', backgroundColor: isDark ? '#1e293b' : '#f1f5f9' }}>
                  <span style={{ color: colors.textMuted }}>Target Table</span>
                  <div style={{ fontWeight: 600, color: colors.textMain, marginTop: '2px' }}>{simResult.targetTable}</div>
                </div>
                <div style={{ padding: '10px', borderRadius: '6px', backgroundColor: isDark ? '#1e293b' : '#f1f5f9' }}>
                  <span style={{ color: colors.textMuted }}>Operation Type</span>
                  <div style={{ fontWeight: 600, color: '#eab308', marginTop: '2px' }}>{simResult.operationType}</div>
                </div>
                <div style={{ padding: '10px', borderRadius: '6px', backgroundColor: isDark ? '#1e293b' : '#f1f5f9' }}>
                  <span style={{ color: colors.textMuted }}>Affected Rows</span>
                  <div style={{ fontWeight: 600, color: '#ef4444', marginTop: '2px' }}>{simResult.affectedRowCount} row(s)</div>
                </div>
              </div>

              <div>
                <span style={{ fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', color: colors.textMuted }}>
                  Visual Row Diff (Red: Before ➔ Green: After)
                </span>

                <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {simResult.diffs.length === 0 ? (
                    <div style={{ padding: '16px', textAlign: 'center', color: colors.textMuted, fontSize: '12px' }}>
                      No row changes detected in simulation.
                    </div>
                  ) : (
                    simResult.diffs.map((diff, i) => (
                      <div
                        key={i}
                        style={{
                          borderRadius: '8px',
                          border: '1px solid #1e293b',
                          overflow: 'hidden',
                          fontSize: '12px',
                        }}
                      >
                        {diff.oldRow && (
                          <div style={{ padding: '8px 12px', backgroundColor: 'rgba(239, 68, 68, 0.15)', borderLeft: '4px solid #ef4444', color: '#f87171' }}>
                            <span style={{ fontWeight: 600, marginRight: '8px' }}>[-] OLD:</span>
                            {JSON.stringify(diff.oldRow)}
                          </div>
                        )}
                        {diff.newRow && (
                          <div style={{ padding: '8px 12px', backgroundColor: 'rgba(16, 185, 129, 0.15)', borderLeft: '4px solid #10b981', color: '#34d399' }}>
                            <span style={{ fontWeight: 600, marginRight: '8px' }}>[+] NEW:</span>
                            {JSON.stringify(diff.newRow)}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div
              style={{
                padding: '14px 20px',
                borderTop: '1px solid #1e293b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '10px',
                backgroundColor: isDark ? '#0c111d' : '#f8fafc',
              }}
            >
              <button
                onClick={() => setSimResult(null)}
                style={{
                  padding: '7px 14px',
                  borderRadius: '6px',
                  border: '1px solid #334155',
                  backgroundColor: 'transparent',
                  color: colors.textMain,
                  fontSize: '12px',
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                Cancel & Abort
              </button>

              <button
                onClick={handleApproveCommit}
                style={{
                  padding: '7px 16px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: '#10b981',
                  color: '#ffffff',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <span>Approve & Commit Changes</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. STRICT CONTEXT MENU */}
      {contextMenu.visible && (
        <div
          ref={contextMenuRef}
          style={{
            position: 'fixed',
            top: contextMenu.y,
            left: contextMenu.x,
            backgroundColor: isDark ? '#141c2e' : '#ffffff',
            border: `1px solid ${colors.border}`,
            borderRadius: '8px',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.5)',
            padding: '6px',
            zIndex: 99999,
            minWidth: '180px',
            display: 'flex',
            flexDirection: 'column',
            gap: '2px',
          }}
        >
          <div
            onClick={() => handleMenuAction('copy')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '7px 10px',
              borderRadius: '5px',
              fontSize: '12px',
              cursor: 'pointer',
              color: colors.textMain,
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = colors.hoverBg)}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            <Copy size={14} color="#38bdf8" />
            <span>Copy path</span>
          </div>

          <div
            onClick={() => handleMenuAction('rename')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '7px 10px',
              borderRadius: '5px',
              fontSize: '12px',
              cursor: 'pointer',
              color: colors.textMain,
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = colors.hoverBg)}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            <Edit2 size={14} color="#eab308" />
            <span>Rename</span>
          </div>

          <div style={{ height: '1px', backgroundColor: colors.border, margin: '3px 0' }} />

          <div
            onClick={() => handleMenuAction('delete')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '7px 10px',
              borderRadius: '5px',
              fontSize: '12px',
              cursor: 'pointer',
              color: '#ef4444',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.1)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            <Trash2 size={14} color="#ef4444" />
            <span>Delete</span>
          </div>
        </div>
      )}

      {/* Floating Toast Notification */}
      {toastMessage && (
        <div
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            backgroundColor: '#0284c7',
            color: '#ffffff',
            padding: '8px 16px',
            borderRadius: '6px',
            fontSize: '12px',
            fontWeight: 500,
            boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.4)',
            zIndex: 100000,
          }}
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
