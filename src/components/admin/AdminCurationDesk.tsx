import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../../services/api';
import {
  X,
  Check,
  ShieldCheck,
  ExternalLink,
  AlertCircle,
  RefreshCw,
  UserCheck,
  UserX,
  Download,
  Search,
  FileText,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Mail,
  MapPin,
  Calendar,
  Copy,
  LogOut,
  Users,
  Clock,
  CheckCircle2,
  XCircle,
  KeyRound,
  Eye,
  EyeOff,
  Trash2,
} from 'lucide-react';

interface AdminCurationDeskProps {
  onClose: () => void;
  onActionCompleted?: () => void;
}

export const AdminCurationDesk: React.FC<AdminCurationDeskProps> = ({
  onClose,
  onActionCompleted,
}) => {
  const [applications, setApplications] = useState<any[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [actionUserId, setActionUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<{
    total_applications: number;
    pending: number;
    approved: number;
    rejected: number;
    total_projects: number;
  } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);

  // Clean inline reject modal (replaces native prompt)
  const [rejectModalUser, setRejectModalUser] = useState<any | null>(null);
  const [rejectReason, setRejectReason] = useState(
    'Application does not meet current editorial focus.'
  );

  // Clean inline permanent delete confirmation modal
  const [deleteModalUser, setDeleteModalUser] = useState<any | null>(null);

  // Admin one-time password reset code modal
  const [issuedResetInfo, setIssuedResetInfo] = useState<{
    code: string;
    email: string;
    name: string;
    expires_at: string;
    email_sent?: boolean;
  } | null>(null);
  const [copiedResetCode, setCopiedResetCode] = useState(false);

  // Lightbox for ID document or avatar preview
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [protectedIdBlobUrl, setProtectedIdBlobUrl] = useState<string | null>(null);
  const [loadingIdDoc, setLoadingIdDoc] = useState(false);

  // In-desk Set / Change Passkey modal state
  const [passkeyModalOpen, setPasskeyModalOpen] = useState(false);
  const [currentPasskeyInput, setCurrentPasskeyInput] = useState('');
  const [newPasskeyInput, setNewPasskeyInput] = useState('');
  const [confirmPasskeyInput, setConfirmPasskeyInput] = useState('');
  const [showPasskeys, setShowPasskeys] = useState(false);
  const [savingPasskey, setSavingPasskey] = useState(false);
  const [passkeyError, setPasskeyError] = useState<string | null>(null);
  const [passkeySuccess, setPasskeySuccess] = useState(false);

  const handleSaveNewPasskey = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasskeyError(null);
    if (newPasskeyInput.trim().length < 6) {
      setPasskeyError('New passkey must be at least 6 characters long.');
      return;
    }
    if (newPasskeyInput.trim() !== confirmPasskeyInput.trim()) {
      setPasskeyError('New passkey and confirmation do not match.');
      return;
    }
    setSavingPasskey(true);
    try {
      await api.changeAdminPasskey(currentPasskeyInput.trim(), newPasskeyInput.trim());
      sessionStorage.setItem('windervale_admin_key', newPasskeyInput.trim());
      setPasskeySuccess(true);
      setCurrentPasskeyInput('');
      setNewPasskeyInput('');
      setConfirmPasskeyInput('');
      setTimeout(() => {
        setPasskeySuccess(false);
        setPasskeyModalOpen(false);
      }, 1500);
    } catch (err: any) {
      setPasskeyError(err.message || 'Failed to update admin passkey.');
    } finally {
      setSavingPasskey(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeFilter]);

  const loadData = async (overrideSearch?: string) => {
    setLoading(true);
    setError(null);
    try {
      const q = overrideSearch !== undefined ? overrideSearch : searchQuery;
      const [appData, statsData] = await Promise.all([
        api.getApplications(activeFilter, q),
        api.getAdminStats().catch(() => null),
      ]);
      const list = appData.applications || [];
      setApplications(list);
      if (statsData) setStats(statsData.stats);

      // Keep selection valid or auto-select first applicant on load
      setSelectedUserId((prev) => {
        if (prev && list.some((a: any) => a.user_id === prev)) return prev;
        return list.length > 0 ? list[0].user_id : null;
      });
    } catch (err: any) {
      setError(err.message || 'Failed to load applications from database');
    } finally {
      setLoading(false);
    }
  };

  // Instant client-side filtering on top of loaded results for snappy typing
  const visibleApplications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return applications;
    return applications.filter((a) => {
      const hay = [
        a.name,
        a.handle,
        a.email,
        a.location,
        a.country,
        ...(a.disciplines || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [applications, searchQuery]);

  const selectedIndex = useMemo(
    () => visibleApplications.findIndex((a) => a.user_id === selectedUserId),
    [visibleApplications, selectedUserId]
  );

  const selectedApplicant =
    selectedIndex >= 0
      ? visibleApplications[selectedIndex]
      : visibleApplications[0] || null;

  // Securely load protected government ID document using admin passkey header
  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    const rawUrl = selectedApplicant?.id_document_url;
    if (!rawUrl) {
      setProtectedIdBlobUrl(null);
      setLoadingIdDoc(false);
      return;
    }
    setLoadingIdDoc(true);
    setProtectedIdBlobUrl(null);
    api
      .fetchProtectedAdminDocument(rawUrl)
      .then((blobUrl) => {
        if (!active) {
          if (blobUrl.startsWith('blob:')) URL.revokeObjectURL(blobUrl);
          return;
        }
        objectUrl = blobUrl;
        setProtectedIdBlobUrl(blobUrl);
      })
      .catch(() => {
        if (active) setProtectedIdBlobUrl(null);
      })
      .finally(() => {
        if (active) setLoadingIdDoc(false);
      });

    return () => {
      active = false;
      if (objectUrl && objectUrl.startsWith('blob:')) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [selectedApplicant?.user_id, selectedApplicant?.id_document_url]);

  const handleSelectApplicant = (userId: string) => {
    setSelectedUserId(userId);
    setMobileShowDetail(true);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadData();
  };

  const handleApprove = async (userId: string) => {
    setActionUserId(userId);
    try {
      await api.approveUser(userId);
      const prevStatus = applications.find((a) => a.user_id === userId)?.approval_status;
      setApplications((prev) =>
        prev.map((app) =>
          app.user_id === userId
            ? {
                ...app,
                approval_status: 'approved',
                verification_status: 'verified',
                email_verified: 1,
              }
            : app
        )
      );
      if (stats) {
        setStats({
          ...stats,
          pending:
            prevStatus === 'pending' ? Math.max(0, stats.pending - 1) : stats.pending,
          rejected:
            prevStatus === 'rejected' ? Math.max(0, stats.rejected - 1) : stats.rejected,
          approved: prevStatus === 'approved' ? stats.approved : stats.approved + 1,
        });
      }
      if (onActionCompleted) onActionCompleted();
    } catch (err: any) {
      alert(err.message || 'Approval failed');
    } finally {
      setActionUserId(null);
    }
  };

  const handleToggleEmailVerification = async (userId: string, currentStatus: boolean) => {
    setActionUserId(userId);
    try {
      const nextStatus = !currentStatus;
      await api.verifyAdminEmail(userId, nextStatus);
      setApplications((prev) =>
        prev.map((app) =>
          app.user_id === userId ? { ...app, email_verified: nextStatus ? 1 : 0 } : app
        )
      );
    } catch (err: any) {
      alert(err.message || 'Failed to update email verification');
    } finally {
      setActionUserId(null);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectModalUser) return;
    const userId = rejectModalUser.user_id;
    const reason = rejectReason.trim() || 'Does not meet current curation criteria.';
    setActionUserId(userId);
    try {
      await api.rejectUser(userId, reason);
      const prevStatus = rejectModalUser.approval_status;
      setApplications((prev) =>
        prev.map((app) =>
          app.user_id === userId
            ? { ...app, approval_status: 'rejected', rejection_reason: reason }
            : app
        )
      );
      if (stats) {
        setStats({
          ...stats,
          pending:
            prevStatus === 'pending' ? Math.max(0, stats.pending - 1) : stats.pending,
          approved:
            prevStatus === 'approved' ? Math.max(0, stats.approved - 1) : stats.approved,
          rejected: prevStatus === 'rejected' ? stats.rejected : stats.rejected + 1,
        });
      }
      setRejectModalUser(null);
      if (onActionCompleted) onActionCompleted();
    } catch (err: any) {
      alert(err.message || 'Rejection failed');
    } finally {
      setActionUserId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteModalUser) return;
    const userId = deleteModalUser.user_id;
    const prevStatus = deleteModalUser.approval_status;
    setActionUserId(userId);
    try {
      await api.deleteAdminUser(userId);
      setApplications((prev) => {
        const next = prev.filter((app) => app.user_id !== userId);
        setSelectedUserId((curr) => (curr === userId ? next[0]?.user_id || null : curr));
        return next;
      });
      if (stats) {
        setStats({
          ...stats,
          total_applications: Math.max(0, stats.total_applications - 1),
          pending: prevStatus === 'pending' ? Math.max(0, stats.pending - 1) : stats.pending,
          approved: prevStatus === 'approved' ? Math.max(0, stats.approved - 1) : stats.approved,
          rejected: prevStatus === 'rejected' ? Math.max(0, stats.rejected - 1) : stats.rejected,
        });
      }
      setDeleteModalUser(null);
      setMobileShowDetail(false);
      if (onActionCompleted) onActionCompleted();
    } catch (err: any) {
      alert(err.message || 'Permanent deletion failed');
    } finally {
      setActionUserId(null);
    }
  };

  const handleIssueResetCode = async (applicant: any) => {
    setActionUserId(applicant.user_id);
    setCopiedResetCode(false);
    try {
      const res = await api.generateAdminResetCode(applicant.user_id);
      setIssuedResetInfo({
        code: res.reset_code,
        email: res.email,
        name: res.name,
        expires_at: res.expires_at,
        email_sent: res.email_sent,
      });
      setApplications((prev) =>
        prev.map((app) =>
          app.user_id === applicant.user_id ? { ...app, pending_reset_request: null } : app
        )
      );
    } catch (err: any) {
      alert(err.message || 'Failed to issue password reset code');
    } finally {
      setActionUserId(null);
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const blob = await api.exportApplicationsCsv();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `windervale_applications_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      alert('Failed to export CSV: ' + (err.message || 'Error'));
    } finally {
      setExporting(false);
    }
  };

  const handleCopyEmail = (email: string) => {
    navigator.clipboard.writeText(email);
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 1800);
  };

  const isImageUrl = (url?: string) => {
    if (!url) return false;
    return /\.(jpg|jpeg|png|webp|gif)(\?.*)?$/i.test(url) || url.startsWith('data:image/');
  };

  const getStatusPill = (status: string) => {
    if (status === 'approved') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#1F6E43] text-white font-mono text-[11px] font-bold uppercase tracking-wider">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Approved</span>
        </span>
      );
    }
    if (status === 'rejected') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-zinc-200 text-black/75 border border-black/30 font-mono text-[11px] font-bold uppercase tracking-wider">
          <XCircle className="w-3.5 h-3.5" />
          <span>Declined</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#722F37] text-white font-mono text-[11px] font-bold uppercase tracking-wider">
        <Clock className="w-3.5 h-3.5" />
        <span>Pending</span>
      </span>
    );
  };

  return (
    <div className="min-h-screen w-full bg-[#fbf6f0] text-black flex flex-col">
      {/* 1. FULL-WIDTH TOP COMMAND BAR */}
      <header className="sticky top-0 z-30 bg-white border-b-[2px] border-black px-4 sm:px-6 lg:px-8 py-3.5">
        <div className="max-w-[1600px] mx-auto flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Brand & Title */}
          <div className="flex items-center gap-3.5">
            <span className="font-brand text-2xl sm:text-3xl text-black lowercase leading-none">
              windervale
            </span>
            <span className="h-6 w-[2px] bg-black/20 hidden sm:inline-block" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-arthouse font-bold text-sm sm:text-base uppercase tracking-wider text-black leading-none">
                  Admin Curation Desk
                </h1>
                <span className="px-2 py-0.5 bg-black text-white font-mono text-[10px] uppercase font-bold">
                  CONSOLE
                </span>
              </div>
              <p className="font-mono text-[11px] text-black/60 mt-0.5 hidden sm:block">
                Review member monographs, verify identity documents, and manage directory access
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center flex-wrap gap-2.5">
            <button
              onClick={() => loadData()}
              disabled={loading}
              className="px-3.5 py-2 bg-white hover:bg-[#fbf6f0] text-black border-[2px] border-black font-mono text-xs font-bold uppercase flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Refresh applications"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              onClick={() => {
                setPasskeyError(null);
                setPasskeySuccess(false);
                setCurrentPasskeyInput(sessionStorage.getItem('windervale_admin_key') || '');
                setNewPasskeyInput('');
                setConfirmPasskeyInput('');
                setPasskeyModalOpen(true);
              }}
              className="px-3.5 py-2 bg-[#fbf6f0] hover:bg-black hover:text-white text-black border-[2px] border-black font-mono text-xs font-bold uppercase flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Set or change your private admin passkey"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Set Passkey</span>
            </button>

            <button
              onClick={handleExportCsv}
              disabled={exporting}
              className="px-3.5 py-2 bg-white hover:bg-black hover:text-white text-black border-[2px] border-black font-mono text-xs font-bold uppercase flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Download full applicants database as CSV"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exporting ? 'Exporting...' : 'Export CSV'}</span>
            </button>

            <button
              onClick={onClose}
              className="px-4 py-2 bg-black hover:bg-[#722F37] text-white border-[2px] border-black font-mono text-xs font-bold uppercase flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Exit Admin Console"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Exit Desk</span>
            </button>
          </div>
        </div>
      </header>

      {/* 2. CLICKABLE STATS OVERVIEW STRIP */}
      {stats && (
        <div className="bg-[#fbf6f0] border-b-[2px] border-black px-4 sm:px-6 lg:px-8 py-3.5">
          <div className="max-w-[1600px] mx-auto grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                id: 'all',
                label: 'Total Registered',
                value: stats.total_applications,
                icon: Users,
                accent: activeFilter === 'all',
              },
              {
                id: 'pending',
                label: 'Pending Review',
                value: stats.pending,
                icon: Clock,
                accent: activeFilter === 'pending',
                highlight: stats.pending > 0,
              },
              {
                id: 'approved',
                label: 'Approved Fellows',
                value: stats.approved,
                icon: CheckCircle2,
                accent: activeFilter === 'approved',
              },
              {
                id: 'rejected',
                label: 'Declined',
                value: stats.rejected,
                icon: XCircle,
                accent: activeFilter === 'rejected',
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.id}
                  onClick={() => setActiveFilter(card.id as any)}
                  className={`p-3.5 sm:p-4 text-left border-[2px] border-black transition-all cursor-pointer flex items-center justify-between ${
                    card.accent
                      ? 'bg-black text-white shadow-[3px_3px_0px_#722F37]'
                      : 'bg-white text-black hover:bg-[#fffdf9] shadow-[2px_2px_0px_#000]'
                  }`}
                >
                  <div>
                    <span
                      className={`font-mono text-[11px] uppercase font-bold block tracking-wider ${
                        card.accent ? 'text-white/70' : 'text-black/60'
                      }`}
                    >
                      {card.label}
                    </span>
                    <span className="font-display font-black text-2xl sm:text-3xl leading-none mt-1.5 block">
                      {card.value}
                    </span>
                  </div>
                  <div
                    className={`w-10 h-10 flex items-center justify-center border ${
                      card.accent
                        ? 'border-white/30 bg-white/10 text-white'
                        : card.highlight
                        ? 'border-[#722F37] bg-[#722F37] text-white'
                        : 'border-black/20 bg-[#fbf6f0] text-black'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {error && (
        <div className="mx-4 sm:mx-6 lg:mx-8 mt-4 p-3.5 bg-[#722F37] text-white border-[2px] border-black font-mono text-xs flex items-center gap-2 max-w-[1600px]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 3. SPACIOUS TWO-COLUMN MASTER-DETAIL WORKSPACE */}
      <main className="flex-1 w-full max-w-[1600px] mx-auto flex flex-col lg:flex-row min-h-0">
        {/* LEFT COLUMN: SEARCHABLE APPLICANT QUEUE */}
        <aside
          className={`w-full lg:w-[390px] xl:w-[430px] shrink-0 bg-white lg:border-r-[2px] border-black flex flex-col ${
            mobileShowDetail ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Search & Filter Controls */}
          <div className="p-4 border-b-[2px] border-black bg-[#fbf6f0] space-y-3">
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-black/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, @handle, email, country..."
                  className="w-full bg-white border-[2px] border-black pl-9 pr-8 py-2.5 font-mono text-xs text-black focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      loadData('');
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-black/50 hover:text-black cursor-pointer"
                    title="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                className="px-3.5 py-2.5 bg-black text-white font-mono text-xs font-bold uppercase border-[2px] border-black hover:bg-[#722F37] cursor-pointer transition-colors"
              >
                Find
              </button>
            </form>

            {/* Filter Pills */}
            <div className="grid grid-cols-4 border-[2px] border-black divide-x-[2px] divide-black bg-white">
              {[
                { id: 'all', label: 'All' },
                { id: 'pending', label: 'Pending' },
                { id: 'approved', label: 'Approved' },
                { id: 'rejected', label: 'Declined' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveFilter(tab.id as any)}
                  className={`py-2 font-mono text-[11px] font-bold uppercase cursor-pointer transition-colors ${
                    activeFilter === tab.id
                      ? 'bg-black text-white'
                      : 'bg-white text-black hover:bg-[#fbf6f0]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between font-mono text-[11px] text-black/60">
              <span>
                Showing <strong className="text-black">{visibleApplications.length}</strong>{' '}
                {visibleApplications.length === 1 ? 'applicant' : 'applicants'}
              </span>
              <span className="uppercase">{activeFilter} queue</span>
            </div>
          </div>

          {/* Scrollable Queue List */}
          <div className="flex-1 overflow-y-auto divide-y divide-black/15 lg:max-h-[calc(100vh-250px)]">
            {loading ? (
              <div className="py-20 text-center font-mono text-xs text-black/60 animate-pulse">
                Loading applications...
              </div>
            ) : visibleApplications.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Check className="w-8 h-8 mx-auto text-black/40" />
                <h3 className="font-arthouse font-bold text-sm uppercase text-black">
                  No Applicants Found
                </h3>
                <p className="font-mono text-xs text-black/60">
                  No records match this filter or search query.
                </p>
              </div>
            ) : (
              visibleApplications.map((app) => {
                const isSelected = selectedApplicant?.user_id === app.user_id;
                return (
                  <button
                    key={app.user_id}
                    onClick={() => handleSelectApplicant(app.user_id)}
                    className={`w-full p-4 text-left transition-colors cursor-pointer flex items-start gap-3.5 border-l-4 ${
                      isSelected
                        ? 'bg-[#fbf6f0] border-l-[#722F37]'
                        : 'bg-white hover:bg-[#fbf6f0]/60 border-l-transparent'
                    }`}
                  >
                    {/* Avatar */}
                    {app.avatar_url ? (
                      <div className="w-12 h-12 border-[2px] border-black overflow-hidden shrink-0 bg-black">
                        <img
                          src={app.avatar_url}
                          alt={app.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="w-12 h-12 border-[2px] border-black bg-black text-white flex items-center justify-center font-fun font-bold text-base shrink-0">
                        {app.name?.slice(0, 2).toUpperCase()}
                      </div>
                    )}

                    {/* Summary Info */}
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-fun font-bold text-base text-black truncate leading-tight">
                            {app.name}
                          </h3>
                          <p className="font-mono text-xs text-black/60 truncate">
                            @{app.handle || 'fellow'} &middot; {app.country || app.location || 'Global'}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                            app.approval_status === 'approved'
                              ? 'bg-[#1F6E43] text-white'
                              : app.approval_status === 'rejected'
                              ? 'bg-zinc-200 text-black/70'
                              : 'bg-[#722F37] text-white'
                          }`}
                        >
                          {app.approval_status === 'approved'
                            ? 'Approved'
                            : app.approval_status === 'rejected'
                            ? 'Declined'
                            : 'Pending'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="font-mono text-[11px] text-black/75 truncate">
                          {app.disciplines?.slice(0, 2).join(', ') || 'Independent Creative'}
                        </span>
                        <span className="font-mono text-[10px] text-black/45 shrink-0">
                          {new Date(app.registered_at).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* RIGHT COLUMN: SPACIOUS FULL CANDIDATE REVIEW DOSSIER */}
        <section
          className={`flex-1 min-w-0 bg-[#fbf6f0] overflow-y-auto lg:max-h-[calc(100vh-175px)] ${
            mobileShowDetail ? 'block' : 'hidden lg:block'
          }`}
        >
          {!selectedApplicant ? (
            <div className="h-full min-h-[420px] flex flex-col items-center justify-center p-10 text-center space-y-3">
              <ShieldCheck className="w-10 h-10 text-black/30" />
              <h2 className="font-fun font-bold text-2xl text-black lowercase">
                select a candidate to review
              </h2>
              <p className="font-mono text-xs text-black/60 max-w-sm">
                Choose any applicant from the queue on the left to inspect their monograph, verify their ID document, and approve or decline access.
              </p>
            </div>
          ) : (
            <div className="p-5 sm:p-8 lg:p-10 max-w-4xl mx-auto space-y-6">
              {/* Top Dossier Toolbar: Back (Mobile) + Prev/Next + Primary Decision Buttons */}
              <div className="bg-white border-[2px] border-black p-4 sm:p-5 shadow-[3px_3px_0px_#000] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setMobileShowDetail(false)}
                    className="lg:hidden px-3 py-1.5 border-[2px] border-black bg-[#fbf6f0] font-mono text-xs font-bold uppercase flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Queue</span>
                  </button>

                  {getStatusPill(selectedApplicant.approval_status)}

                  <div className="flex items-center gap-1 ml-1">
                    <button
                      onClick={() => {
                        if (selectedIndex > 0) {
                          setSelectedUserId(visibleApplications[selectedIndex - 1].user_id);
                        }
                      }}
                      disabled={selectedIndex <= 0}
                      className="p-1.5 border border-black bg-white hover:bg-black hover:text-white disabled:opacity-30 cursor-pointer transition-colors"
                      title="Previous applicant"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="font-mono text-xs text-black/60 px-2">
                      {selectedIndex + 1} / {visibleApplications.length}
                    </span>
                    <button
                      onClick={() => {
                        if (selectedIndex < visibleApplications.length - 1) {
                          setSelectedUserId(visibleApplications[selectedIndex + 1].user_id);
                        }
                      }}
                      disabled={selectedIndex >= visibleApplications.length - 1}
                      className="p-1.5 border border-black bg-white hover:bg-black hover:text-white disabled:opacity-30 cursor-pointer transition-colors"
                      title="Next applicant"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Primary Actions */}
                <div className="flex items-center flex-wrap gap-2.5">
                  {selectedApplicant.approval_status !== 'rejected' && (
                    <button
                      onClick={() => {
                        setRejectReason(
                          selectedApplicant.rejection_reason ||
                            'Application does not meet current editorial focus.'
                        );
                        setRejectModalUser(selectedApplicant);
                      }}
                      disabled={actionUserId === selectedApplicant.user_id}
                      className="px-4 py-2.5 border-[2px] border-black bg-white hover:bg-[#722F37] hover:text-white text-black font-mono text-xs font-bold uppercase flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                    >
                      <UserX className="w-4 h-4" />
                      <span>Decline</span>
                    </button>
                  )}

                  {selectedApplicant.approval_status !== 'approved' && (
                    <button
                      onClick={() => handleApprove(selectedApplicant.user_id)}
                      disabled={actionUserId === selectedApplicant.user_id}
                      className="px-5 py-2.5 border-[2px] border-black bg-[#1F6E43] hover:bg-black text-white font-mono text-xs font-bold uppercase flex items-center gap-1.5 cursor-pointer transition-colors shadow-[2px_2px_0px_#000] disabled:opacity-50"
                    >
                      <UserCheck className="w-4 h-4" />
                      <span>
                        {actionUserId === selectedApplicant.user_id
                          ? 'Approving...'
                          : 'Approve & Verify'}
                      </span>
                    </button>
                  )}

                  <button
                    onClick={() => handleIssueResetCode(selectedApplicant)}
                    disabled={actionUserId === selectedApplicant.user_id}
                    className={`px-3.5 py-2.5 border-[2px] border-black font-mono text-xs font-bold uppercase flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
                      selectedApplicant.pending_reset_request
                        ? 'bg-[#b45309] text-white hover:bg-black'
                        : 'bg-white text-black hover:bg-black hover:text-white'
                    }`}
                    title="Generate a one-time 24h password recovery code for this user"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>
                      {selectedApplicant.pending_reset_request ? 'Reset Requested' : 'Reset Code'}
                    </span>
                  </button>

                  <button
                    onClick={() => setDeleteModalUser(selectedApplicant)}
                    disabled={actionUserId === selectedApplicant.user_id}
                    className="px-3.5 py-2.5 border-[2px] border-[#722F37] bg-white hover:bg-[#722F37] hover:text-white text-[#722F37] font-mono text-xs font-bold uppercase flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                    title="Permanently delete this profile"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>

              {/* Candidate Profile Card */}
              <div className="bg-white border-[2px] border-black p-6 sm:p-8 shadow-[3px_3px_0px_#000] space-y-6">
                {/* Identity Row */}
                <div className="flex flex-col sm:flex-row sm:items-start gap-5 border-b border-black/15 pb-6">
                  {selectedApplicant.avatar_url ? (
                    <button
                      type="button"
                      onClick={() => setPreviewImageUrl(selectedApplicant.avatar_url)}
                      className="w-20 h-20 sm:w-24 sm:h-24 border-[2px] border-black overflow-hidden shrink-0 bg-black cursor-zoom-in"
                      title="Click to enlarge portrait"
                    >
                      <img
                        src={selectedApplicant.avatar_url}
                        alt={selectedApplicant.name}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ) : (
                    <div className="w-20 h-20 sm:w-24 sm:h-24 border-[2px] border-black bg-black text-white flex items-center justify-center font-fun font-bold text-2xl shrink-0">
                      {selectedApplicant.name?.slice(0, 2).toUpperCase()}
                    </div>
                  )}

                  <div className="flex-1 min-w-0 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="font-fun font-bold text-2xl sm:text-3xl text-black leading-tight">
                        {selectedApplicant.name}
                      </h2>
                      <span className="font-mono text-xs font-bold px-2.5 py-1 bg-black text-white">
                        @{selectedApplicant.handle || 'fellow'}
                      </span>
                    </div>

                    {/* Metadata Grid */}
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-xs text-black/75">
                      <span className="inline-flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-black/50" />
                        <span>{selectedApplicant.email}</span>
                        <button
                          type="button"
                          onClick={() => handleCopyEmail(selectedApplicant.email)}
                          className="p-0.5 hover:text-black text-black/45 cursor-pointer"
                          title="Copy email"
                        >
                          {copiedEmail ? (
                            <Check className="w-3.5 h-3.5 text-[#1F6E43]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </span>

                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-black/50" />
                        <span>
                          {selectedApplicant.location || 'Unspecified'}
                          {selectedApplicant.country ? `, ${selectedApplicant.country}` : ''}
                        </span>
                      </span>

                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-black/50" />
                        <span>
                          Joined {new Date(selectedApplicant.registered_at).toLocaleDateString()}
                        </span>
                      </span>
                    </div>

                    {/* Email Verification Toggle + Disciplines */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleEmailVerification(
                            selectedApplicant.user_id,
                            !!selectedApplicant.email_verified
                          )
                        }
                        disabled={actionUserId === selectedApplicant.user_id}
                        className={`font-mono text-xs font-bold uppercase px-3 py-1 border border-black cursor-pointer transition-colors ${
                          selectedApplicant.email_verified
                            ? 'bg-[#1F6E43]/10 text-[#1F6E43] border-[#1F6E43] hover:bg-[#1F6E43] hover:text-white'
                            : 'bg-[#fbf6f0] text-[#722F37] border-[#722F37] hover:bg-[#722F37] hover:text-white'
                        }`}
                        title="Click to toggle email verification status"
                      >
                        {selectedApplicant.email_verified
                          ? '✓ Email Verified'
                          : 'Verify Email Now'}
                      </button>

                      {selectedApplicant.disciplines?.map((d: string) => (
                        <span
                          key={d}
                          className="font-mono text-xs font-bold uppercase px-2.5 py-1 bg-[#fbf6f0] border border-black/25 text-black"
                        >
                          {d}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Rejection Rationale Banner (if declined) */}
                {selectedApplicant.approval_status === 'rejected' &&
                  selectedApplicant.rejection_reason && (
                    <div className="p-4 bg-[#722F37]/10 border-[1.5px] border-[#722F37] font-mono text-xs text-[#722F37]">
                      <strong className="uppercase block mb-1">Rejection Rationale:</strong>
                      <span>{selectedApplicant.rejection_reason}</span>
                    </div>
                  )}

                {/* Bio */}
                <div className="space-y-2">
                  <span className="font-mono text-xs uppercase font-bold tracking-wider text-black/60 block">
                    Creative Statement &amp; Bio
                  </span>
                  <p className="font-serif text-sm sm:text-base text-black/90 leading-relaxed bg-[#fbf6f0] p-4 sm:p-5 border-l-4 border-black">
                    {selectedApplicant.bio
                      ? `"${selectedApplicant.bio}"`
                      : 'No bio statement provided.'}
                  </p>
                </div>

                {/* Offerings & Seeking (Clean, readable light cards) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-5 border-[1.5px] border-black bg-[#fbf6f0] space-y-2">
                    <span className="font-mono text-xs font-bold uppercase tracking-wider text-black block">
                      What They Offer
                    </span>
                    <p className="font-serif text-sm text-black/85 leading-relaxed">
                      {selectedApplicant.offerings || 'None specified.'}
                    </p>
                  </div>

                  <div className="p-5 border-[1.5px] border-black bg-white space-y-2">
                    <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#722F37] block">
                      What They Are Seeking
                    </span>
                    <p className="font-serif text-sm text-black/85 leading-relaxed">
                      {selectedApplicant.collaboration_interests ||
                        'Open to independent collaborations.'}
                    </p>
                  </div>
                </div>

                {/* Identity Document & Portfolio Proofs */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-black/15">
                  {/* ID Verification Document */}
                  <div className="p-5 border-[1.5px] border-black bg-[#fbf6f0] space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold uppercase tracking-wider text-black flex items-center gap-1.5">
                        <FileText className="w-4 h-4" />
                        <span>
                          {selectedApplicant.id_document_type
                            ? `${selectedApplicant.id_document_type} Document`
                            : 'Government ID Proof'}
                        </span>
                      </span>
                    </div>

                    {selectedApplicant.id_document_url ? (
                      <div className="space-y-3">
                        {isImageUrl(selectedApplicant.id_document_url) && (
                          <button
                            type="button"
                            disabled={!protectedIdBlobUrl}
                            onClick={() => protectedIdBlobUrl && setPreviewImageUrl(protectedIdBlobUrl)}
                            className="w-full h-40 border border-black bg-white overflow-hidden block cursor-zoom-in disabled:cursor-wait"
                            title="Click to enlarge ID document"
                          >
                            {protectedIdBlobUrl ? (
                              <img
                                src={protectedIdBlobUrl}
                                alt="Submitted ID Document"
                                className="w-full h-full object-contain"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center font-mono text-xs text-black/55">
                                {loadingIdDoc ? 'Decrypting protected ID preview...' : 'Protected ID ready'}
                              </div>
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!protectedIdBlobUrl}
                          onClick={() => {
                            if (protectedIdBlobUrl) {
                              window.open(protectedIdBlobUrl, '_blank', 'noopener,noreferrer');
                            }
                          }}
                          className="inline-flex items-center gap-2 px-4 py-2 bg-black text-white hover:bg-[#722F37] font-mono text-xs font-bold uppercase transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>{loadingIdDoc ? 'Loading ID...' : 'Open Full ID Document'}</span>
                        </button>
                      </div>
                    ) : (
                      <p className="font-mono text-xs text-black/55 italic">
                        No ID document attached to this application.
                      </p>
                    )}
                  </div>

                  {/* Portfolio Link */}
                  <div className="p-5 border-[1.5px] border-black bg-white space-y-3 flex flex-col justify-between">
                    <div className="space-y-2">
                      <span className="font-mono text-xs font-bold uppercase tracking-wider text-black flex items-center gap-1.5">
                        <ExternalLink className="w-4 h-4" />
                        <span>Portfolio &amp; Work Archive</span>
                      </span>
                      {selectedApplicant.portfolio_url ? (
                        <p className="font-mono text-xs text-black/70 break-all">
                          {selectedApplicant.portfolio_url}
                        </p>
                      ) : (
                        <p className="font-mono text-xs text-black/55 italic">
                          No portfolio link submitted.
                        </p>
                      )}
                    </div>

                    {selectedApplicant.portfolio_url && (
                      <div>
                        <a
                          href={
                            selectedApplicant.portfolio_url.startsWith('http')
                              ? selectedApplicant.portfolio_url
                              : `https://${selectedApplicant.portfolio_url}`
                          }
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 px-4 py-2 border-[2px] border-black bg-[#fbf6f0] hover:bg-black hover:text-white text-black font-mono text-xs font-bold uppercase transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Open Portfolio Archive</span>
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </main>

      {/* INLINE REJECTION RATIONALE MODAL */}
      {rejectModalUser && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border-[2.5px] border-black p-6 space-y-4 shadow-[6px_6px_0px_#000]">
            <div className="flex items-center justify-between border-b-[2px] border-black pb-3">
              <h3 className="font-arthouse font-bold text-sm uppercase tracking-wider text-black">
                Decline Application &middot; {rejectModalUser.name}
              </h3>
              <button
                onClick={() => setRejectModalUser(null)}
                className="p-1 border border-black hover:bg-black hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmReject} className="space-y-4">
              <div>
                <label className="block font-mono text-xs font-bold uppercase text-black mb-1.5">
                  Editorial Rejection Rationale
                </label>
                <textarea
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  className="w-full p-3 bg-[#fbf6f0] border-[2px] border-black font-mono text-xs text-black focus:outline-none focus:bg-white resize-none"
                  placeholder="Enter reason for declining this application..."
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setRejectModalUser(null)}
                  className="px-4 py-2 border-[2px] border-black bg-white text-black font-mono text-xs font-bold uppercase hover:bg-[#fbf6f0] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionUserId === rejectModalUser.user_id}
                  className="px-4 py-2 border-[2px] border-black bg-[#722F37] hover:bg-black text-white font-mono text-xs font-bold uppercase cursor-pointer transition-colors disabled:opacity-50"
                >
                  {actionUserId === rejectModalUser.user_id
                    ? 'Declining...'
                    : 'Confirm Decline'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SET / CHANGE ADMIN PASSKEY MODAL */}
      {passkeyModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border-[2.5px] border-black p-6 space-y-4 shadow-[6px_6px_0px_#000]">
            <div className="flex items-center justify-between border-b-[2px] border-black pb-3">
              <h3 className="font-arthouse font-bold text-sm uppercase tracking-wider text-black flex items-center gap-2">
                <KeyRound className="w-4 h-4" />
                <span>Set Private Admin Passkey</span>
              </h3>
              <button
                onClick={() => setPasskeyModalOpen(false)}
                className="p-1 border border-black hover:bg-black hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {passkeySuccess ? (
              <div className="py-6 text-center space-y-2">
                <CheckCircle2 className="w-10 h-10 text-[#1F6E43] mx-auto" />
                <p className="font-fun font-bold text-lg text-black">Passkey Updated!</p>
                <p className="font-mono text-xs text-black/70">
                  Your new private passkey is now active and saved securely.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSaveNewPasskey} className="space-y-4">
                <p className="font-mono text-xs text-black/70 leading-relaxed">
                  Set your own secret passkey here. The old passkey will stop working immediately.
                </p>

                {passkeyError && (
                  <div className="p-3 bg-[#722F37] text-white border border-black font-mono text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{passkeyError}</span>
                  </div>
                )}

                <div>
                  <label className="block font-mono text-xs font-bold uppercase text-black mb-1">
                    Current Passkey
                  </label>
                  <input
                    type={showPasskeys ? 'text' : 'password'}
                    required
                    value={currentPasskeyInput}
                    onChange={(e) => setCurrentPasskeyInput(e.target.value)}
                    className="w-full p-2.5 bg-[#fbf6f0] border-[2px] border-black font-mono text-xs text-black focus:outline-none focus:bg-white"
                    placeholder="Enter current passkey..."
                  />
                </div>

                <div>
                  <label className="block font-mono text-xs font-bold uppercase text-black mb-1">
                    New Passkey (min 6 characters)
                  </label>
                  <input
                    type={showPasskeys ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={newPasskeyInput}
                    onChange={(e) => setNewPasskeyInput(e.target.value)}
                    className="w-full p-2.5 bg-[#fbf6f0] border-[2px] border-black font-mono text-xs text-black focus:outline-none focus:bg-white"
                    placeholder="Enter your new secret passkey..."
                  />
                </div>

                <div>
                  <label className="block font-mono text-xs font-bold uppercase text-black mb-1">
                    Confirm New Passkey
                  </label>
                  <input
                    type={showPasskeys ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPasskeyInput}
                    onChange={(e) => setConfirmPasskeyInput(e.target.value)}
                    className="w-full p-2.5 bg-[#fbf6f0] border-[2px] border-black font-mono text-xs text-black focus:outline-none focus:bg-white"
                    placeholder="Re-enter your new passkey..."
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setShowPasskeys((s) => !s)}
                  className="inline-flex items-center gap-1.5 font-mono text-xs text-black/65 hover:text-black cursor-pointer"
                >
                  {showPasskeys ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showPasskeys ? 'Hide passkeys' : 'Show passkeys'}</span>
                </button>

                <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-black/15">
                  <button
                    type="button"
                    onClick={() => setPasskeyModalOpen(false)}
                    className="px-4 py-2 border-[2px] border-black bg-white text-black font-mono text-xs font-bold uppercase hover:bg-[#fbf6f0] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingPasskey}
                    className="px-4 py-2 border-[2px] border-black bg-black hover:bg-[#722F37] text-white font-mono text-xs font-bold uppercase cursor-pointer transition-colors disabled:opacity-50"
                  >
                    {savingPasskey ? 'Saving...' : 'Save New Passkey'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ISSUED ONE-TIME PASSWORD RESET CODE MODAL */}
      {issuedResetInfo && (
        <div
          onClick={() => setIssuedResetInfo(null)}
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border-[2.5px] border-black shadow-[6px_6px_0px_#000] p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b-2 border-black pb-3">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-black" />
                <h3 className="font-fun font-bold text-lg text-black">
                  One-Time Recovery Code
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIssuedResetInfo(null)}
                className="p-1 text-black/60 hover:text-black cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="font-mono text-xs text-black/80 leading-relaxed">
              {issuedResetInfo.email_sent ? (
                <>
                  We automatically emailed this code to <strong>{issuedResetInfo.name}</strong> ({issuedResetInfo.email}). You can also copy it below if needed (valid 24 hours, single use).
                </>
              ) : (
                <>
                  Send this one-time code to <strong>{issuedResetInfo.name}</strong> ({issuedResetInfo.email}). They can enter it under <strong>Forgot Password &rarr; Have Reset Code</strong> at <strong>wvlab.tech</strong> (valid for 24 hours, single use).
                </>
              )}
            </p>

            <div className="p-4 bg-[#fbf6f0] border-[2px] border-black flex items-center justify-between gap-3">
              <code className="font-mono font-bold text-lg tracking-widest text-black select-all">
                {issuedResetInfo.code}
              </code>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(issuedResetInfo.code);
                  setCopiedResetCode(true);
                  setTimeout(() => setCopiedResetCode(false), 2000);
                }}
                className="px-3 py-1.5 bg-black hover:bg-[#1F6E43] text-white font-mono text-xs font-bold uppercase flex items-center gap-1.5 cursor-pointer"
              >
                {copiedResetCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedResetCode ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <div className="flex justify-end pt-2 border-t border-black/15">
              <button
                type="button"
                onClick={() => setIssuedResetInfo(null)}
                className="px-4 py-2 border-[2px] border-black bg-black text-white font-mono text-xs font-bold uppercase hover:bg-[#722F37] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PERMANENT DELETE CONFIRMATION MODAL */}
      {deleteModalUser && (
        <div
          onClick={() => setDeleteModalUser(null)}
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border-[2.5px] border-black shadow-[6px_6px_0px_#000] p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b-2 border-black pb-3">
              <div className="flex items-center gap-2 text-[#722F37]">
                <Trash2 className="w-4 h-4" />
                <h3 className="font-fun font-bold text-lg text-black">
                  Permanently Delete Profile
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteModalUser(null)}
                className="p-1 text-black/60 hover:text-black cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="font-mono text-xs text-black/80 leading-relaxed">
              This will permanently erase <strong>{deleteModalUser.name}</strong> ({deleteModalUser.email}) and all their profile data from the database. This cannot be undone.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-black/15">
              <button
                type="button"
                onClick={() => setDeleteModalUser(null)}
                className="px-4 py-2 border-[2px] border-black bg-white text-black font-mono text-xs font-bold uppercase hover:bg-[#fbf6f0] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={actionUserId === deleteModalUser.user_id}
                className="px-4 py-2 border-[2px] border-black bg-[#722F37] hover:bg-black text-white font-mono text-xs font-bold uppercase cursor-pointer transition-colors disabled:opacity-50"
              >
                {actionUserId === deleteModalUser.user_id ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FULLSCREEN IMAGE PREVIEW LIGHTBOX */}
      {previewImageUrl && (
        <div
          onClick={() => setPreviewImageUrl(null)}
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4 sm:p-8 cursor-zoom-out"
        >
          <button
            onClick={() => setPreviewImageUrl(null)}
            className="absolute top-4 right-4 p-2 bg-white text-black border-2 border-black hover:bg-[#722F37] hover:text-white cursor-pointer"
            title="Close preview"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={previewImageUrl}
            alt="Full preview"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88vh] object-contain border-2 border-white bg-black cursor-default"
          />
        </div>
      )}
    </div>
  );
};
