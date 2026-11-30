import React, { useState, useEffect } from 'react';
import { RightRecord, ProjectMember, RightsHistoryItem, IpSlipSheet } from '../../../types';
import { api } from '../../../services/api';
import { SlipSheetModal } from './SlipSheetModal';
import {
  Shield,
  ShieldCheck,
  Plus,
  Trash2,
  Maximize2,
  X,
  PieChart,
  Key,
  DollarSign,
  Award,
  Layers,
  CheckCircle2,
  Globe,
  Clock,
  Lock,
  FileCheck,
  Edit2,
  History,
  AlertTriangle,
  AlertCircle,
  Download,
  Copy,
  Check,
  Search,
  Printer,
  Sparkles,
  ExternalLink,
  Sliders,
  FileText
} from 'lucide-react';

interface ToolProps {
  projectId: string;
  members: ProjectMember[];
  userRole: 'owner' | 'member' | 'viewer';
  onEnterFocus: () => void;
  isFocusMode: boolean;
  onNavigateModule?: (moduleKey: string) => void;
}

const ASSET_TYPES = [
  'Composition',
  'Master Recording',
  'Script / Screenplay',
  'Footage / Film Print',
  'Photograph',
  'Illustration',
  'Artwork',
  'Manuscript',
  'Final Master Film',
  'Packaging / Identity',
  'Other Creative Asset'
];

const PERMISSION_OPTIONS = [
  { id: 'reproduce', label: 'Reproduce' },
  { id: 'distribute', label: 'Distribute' },
  { id: 'license', label: 'License' },
  { id: 'adapt', label: 'Adapt' },
  { id: 'publish', label: 'Publish' },
  { id: 'exhibit', label: 'Exhibit' },
  { id: 'sync', label: 'Synchronize (Sync)' },
  { id: 'sublicense', label: 'Sublicense' },
  { id: 'monetize', label: 'Monetize' }
];

export const RightsTool: React.FC<ToolProps> = ({
  projectId,
  members,
  userRole,
  onEnterFocus,
  isFocusMode,
  onNavigateModule
}) => {
  const [rights, setRights] = useState<RightRecord[]>([]);
  const [totalPercentage, setTotalPercentage] = useState(0);
  const [disclaimer, setDisclaimer] = useState('');
  const [loading, setLoading] = useState(true);
  const [activeAssetFilter, setActiveAssetFilter] = useState('ALL');
  const [createModal, setCreateModal] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [rightsHistory, setRightsHistory] = useState<RightsHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [editingRight, setEditingRight] = useState<RightRecord | null>(null);

  // Form states
  const [contributorName, setContributorName] = useState('');
  const [userId, setUserId] = useState('');
  const [role, setRole] = useState('');
  const [ownershipPercentage, setOwnershipPercentage] = useState('50');
  const [assetName, setAssetName] = useState('Master Creative Asset');
  const [assetType, setAssetType] = useState(ASSET_TYPES[0]);
  const [permissions, setPermissions] = useState<string[]>(['reproduce', 'distribute', 'monetize']);
  const [territory, setTerritory] = useState('Worldwide');
  const [duration, setDuration] = useState('Perpetual');
  const [exclusivity, setExclusivity] = useState<'exclusive' | 'non-exclusive'>('non-exclusive');
  const [restrictions, setRestrictions] = useState('');
  const [approvalRequirements, setApprovalRequirements] = useState('');
  const [streamingSplit, setStreamingSplit] = useState('50');
  const [syncSplit, setSyncSplit] = useState('50');
  const [licensingSplit, setLicensingSplit] = useState('50');
  const [rightsDetails, setRightsDetails] = useState('');
  const [notes, setNotes] = useState('');
  const [ipClassification, setIpClassification] = useState<'new_work' | 'background' | 'third_party_licensed'>('new_work');
  const [sourceAttribution, setSourceAttribution] = useState('');
  const [externalLicenseUrl, setExternalLicenseUrl] = useState('');
  const [licenseExpiryDate, setLicenseExpiryDate] = useState('');

  // Sub-tabs
  const [activeTab, setActiveTab] = useState<'ledger' | 'slip_sheets'>('ledger');

  // Slip Sheets state
  const [slipSheets, setSlipSheets] = useState<IpSlipSheet[]>([]);
  const [loadingSlipSheets, setLoadingSlipSheets] = useState(false);
  const [viewingSlipSheet, setViewingSlipSheet] = useState<IpSlipSheet | null>(null);
  const [createSlipModal, setCreateSlipModal] = useState(false);

  // New Slip Sheet form state
  const [slipTitle, setSlipTitle] = useState('');
  const [slipAssetType, setSlipAssetType] = useState(ASSET_TYPES[0]);
  const [slipCreatorName, setSlipCreatorName] = useState('');
  const [slipCreatorRole, setSlipCreatorRole] = useState('');
  const [slipOwnership, setSlipOwnership] = useState('100');
  const [slipTerritory, setSlipTerritory] = useState('Worldwide');
  const [slipExclusivity, setSlipExclusivity] = useState<'exclusive' | 'non-exclusive'>('exclusive');
  const [slipFileName, setSlipFileName] = useState('');
  const [slipFileSize, setSlipFileSize] = useState('');
  const [slipNotes, setSlipNotes] = useState('');
  const [slipPermittedUses, setSlipPermittedUses] = useState<string[]>([
    'reproduce',
    'distribute',
    'exhibit',
    'monetize'
  ]);

  // Provenance Verifier state
  const [verifyingQuery, setVerifyingQuery] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verificationResult, setVerificationResult] = useState<any>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    loadRights();
    loadSlipSheets();
  }, [projectId]);

  const loadSlipSheets = async () => {
    setLoadingSlipSheets(true);
    try {
      const data = await api.getSlipSheets(projectId);
      setSlipSheets(data.slip_sheets || []);
    } catch (err) {
      console.error('Failed to load slip sheets:', err);
    } finally {
      setLoadingSlipSheets(false);
    }
  };

  const handleStampRight = async (rightId: string) => {
    try {
      const res = await api.stampRightsSlipSheet(projectId, rightId);
      if (res.slip_sheet) {
        setViewingSlipSheet(res.slip_sheet);
        loadSlipSheets();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to issue time-stamped slip sheet');
    }
  };

  const handleStampAllRights = async () => {
    if (rights.length === 0) return;
    try {
      for (const r of rights) {
        await api.stampRightsSlipSheet(projectId, r.id);
      }
      loadSlipSheets();
      alert('All rights records have been cryptographically time-stamped and issued official slip sheets.');
    } catch (err: any) {
      alert(err.message || 'Failed to stamp all rights');
    }
  };

  const handleCreateSlipSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slipTitle || !slipCreatorName) return;

    try {
      const res = await api.createSlipSheet(projectId, {
        title: slipTitle,
        asset_type: slipAssetType,
        creator_name: slipCreatorName,
        creator_role: slipCreatorRole,
        ownership_percentage: parseFloat(slipOwnership) || 100,
        territory: slipTerritory,
        exclusivity: slipExclusivity,
        permitted_uses: slipPermittedUses,
        file_name: slipFileName || undefined,
        file_size: slipFileSize || undefined,
        notes: slipNotes,
        source_module: 'rights'
      });

      setCreateSlipModal(false);
      setSlipTitle('');
      setSlipCreatorName('');
      setSlipFileName('');
      setSlipFileSize('');
      setSlipNotes('');
      loadSlipSheets();
      if (res.slip_sheet) {
        setViewingSlipSheet(res.slip_sheet);
      }
    } catch (err: any) {
      alert(err.message || 'Failed to register time-stamped slip sheet');
    }
  };

  const handleVerifyQuery = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!verifyingQuery.trim()) return;

    setVerifying(true);
    setVerificationResult(null);
    try {
      const res = await api.verifySlipSheet(verifyingQuery.trim());
      setVerificationResult(res);
    } catch (err: any) {
      setVerificationResult({ verified: false, message: 'Cryptographic record not found in register.' });
    } finally {
      setVerifying(false);
    }
  };

  const handleDeleteSlipSheet = async (id: string) => {
    if (!confirm('Unlink this slip sheet from project register?')) return;
    try {
      await api.deleteSlipSheet(projectId, id);
      loadSlipSheets();
    } catch (err) {
      console.error(err);
    }
  };

  const handleCopyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleExportAllSlipSheets = () => {
    if (slipSheets.length === 0) return;
    let md = `# WINDERVALE PROJECT MASTER IP SLIP SHEETS DOSSIER\n`;
    md += `Project ID: ${projectId}\n`;
    md += `Generated: ${new Date().toISOString()}\n`;
    md += `Total Sealed Slip Sheets: ${slipSheets.length}\n`;
    md += `Cryptographic Engine: SHA-256 (FIPS 180-4 Standard)\n\n`;
    md += `======================================================================\n\n`;

    slipSheets.forEach((s, idx) => {
      md += `[SLIP SHEET 0${idx + 1}] ${s.serial_number}\n`;
      md += `Title: ${s.title} (${s.asset_type})\n`;
      md += `Creator: ${s.creator_name} (${s.creator_role || 'Creator'}) - ${s.ownership_percentage}% Equity\n`;
      md += `Timestamp (UTC): ${s.timestamp_iso}\n`;
      md += `Epoch Milliseconds: ${s.timestamp_epoch}\n`;
      md += `SHA-256 Fingerprint: ${s.fingerprint_sha256}\n`;
      md += `Territory: ${s.territory || 'Worldwide'} | Exclusivity: ${s.exclusivity || 'exclusive'}\n`;
      if (s.file_name) md += `Associated File: ${s.file_name} (${s.file_size || 'N/A'})\n`;
      md += `Permitted Uses: ${(s.permitted_uses || []).join(', ')}\n`;
      md += `Covenant: ${s.legal_covenant}\n`;
      if (s.notes) md += `Notes: ${s.notes}\n`;
      md += `\n----------------------------------------------------------------------\n\n`;
    });

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ip_slip_sheets_dossier_${projectId}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const loadRights = async () => {
    setLoading(true);
    try {
      const data = await api.getRights(projectId);
      setRights(data.rights || []);
      setTotalPercentage(data.totalPercentage || 0);
      setDisclaimer(data.disclaimer || '');
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleExportRightsCsv = () => {
    if (rights.length === 0) return;
    const headers = [
      'Right ID',
      'Contributor',
      'Role',
      'Asset Name',
      'Asset Type',
      'Ownership %',
      'Territory',
      'Exclusivity',
      'Contractual Status',
      'Background IP',
      'Streaming Split %',
      'Sync Split %',
      'Licensing Split %'
    ];
    const rows = rights.map(r => [
      `"${r.id}"`,
      `"${(r.contributor_name || '').replace(/"/g, '""')}"`,
      `"${(r.role || '').replace(/"/g, '""')}"`,
      `"${(r.asset_name || '').replace(/"/g, '""')}"`,
      `"${(r.asset_type || '').replace(/"/g, '""')}"`,
      r.ownership_percentage ?? 0,
      `"${(r.territory || 'Worldwide').replace(/"/g, '""')}"`,
      `"${r.exclusivity || 'non-exclusive'}"`,
      `"${r.contractual_status || 'unconfirmed'}"`,
      r.is_background_ip ? 'YES' : 'NO',
      r.revenue_splits?.streaming ?? 0,
      r.revenue_splits?.sync ?? 0,
      r.revenue_splits?.licensing ?? 0
    ]);
    const csvContent = [headers.join(','), ...rows.map(row => row.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `rights_registry_${projectId}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportRightsDossier = () => {
    if (rights.length === 0) return;
    let dossier = `# WINDERVALE PROJECT RIGHTS DOSSIER & IP REGISTER\n`;
    dossier += `Project ID: ${projectId}\n`;
    dossier += `Generated: ${new Date().toISOString()}\n`;
    dossier += `Total Equity Recorded: ${totalPercentage}%\n\n`;
    dossier += `============================================================\n\n`;
    rights.forEach((r, idx) => {
      dossier += `[ENTRY 0${idx + 1}] ${r.asset_name || 'Creative Asset'} (${r.asset_type || 'Unspecified'})\n`;
      dossier += `Contributor: ${r.contributor_name} (${r.role})\n`;
      dossier += `IP Ownership: ${r.ownership_percentage}%\n`;
      dossier += `Classification: ${r.ip_classification || (r.is_background_ip ? 'Background IP' : 'New Project Work')}\n`;
      if (r.source_attribution) dossier += `Attribution/Licensor: ${r.source_attribution}\n`;
      if (r.external_license_url) dossier += `License Document URL: ${r.external_license_url}\n`;
      if (r.license_expiry_date) dossier += `Expiration Date: ${r.license_expiry_date}\n`;
      dossier += `Territory: ${r.territory || 'Worldwide'} | Duration: ${r.duration || 'Perpetual'} | ${r.exclusivity || 'non-exclusive'}\n`;
      dossier += `Permissions: ${(r.permissions || []).join(', ')}\n`;
      dossier += `Commercial Revenue Splits: Streaming ${r.revenue_splits?.streaming ?? 0}%, Sync ${r.revenue_splits?.sync ?? 0}%, Licensing ${r.revenue_splits?.licensing ?? 0}%\n`;
      if (r.restrictions) dossier += `Restrictions: ${r.restrictions}\n`;
      if (r.notes) dossier += `Notes: ${r.notes}\n`;
      dossier += `\n------------------------------------------------------------\n\n`;
    });
    const blob = new Blob([dossier], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `rights_dossier_${projectId}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contributorName || !role || !ownershipPercentage) return;

    try {
      await api.createRight(projectId, {
        contributor_name: contributorName,
        user_id: userId || undefined,
        role,
        ownership_percentage: parseFloat(ownershipPercentage),
        asset_name: assetName || 'Project IP',
        asset_type: assetType,
        permissions,
        territory: territory || 'Worldwide',
        duration: duration || 'Perpetual',
        exclusivity,
        restrictions,
        approval_requirements: approvalRequirements,
        revenue_splits: {
          streaming: parseFloat(streamingSplit) || 0,
          sync: parseFloat(syncSplit) || 0,
          licensing: parseFloat(licensingSplit) || 0
        },
        rights_details: rightsDetails,
        notes,
        ip_classification: ipClassification,
        is_background_ip: ipClassification === 'background' ? 1 : 0,
        source_attribution: sourceAttribution,
        external_license_url: externalLicenseUrl,
        license_expiry_date: licenseExpiryDate
      });

      // Reset form
      setContributorName('');
      setUserId('');
      setRole('');
      setOwnershipPercentage('50');
      setRestrictions('');
      setApprovalRequirements('');
      setRightsDetails('');
      setNotes('');
      setIpClassification('new_work');
      setSourceAttribution('');
      setExternalLicenseUrl('');
      setLicenseExpiryDate('');
      setCreateModal(false);
      loadRights();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Remove this rights record from ledger?')) return;
    try {
      await api.deleteRight(projectId, id);
      loadRights();
    } catch (err) {
      console.error(err);
    }
  };

  const loadHistory = async () => {
    setLoadingHistory(true);
    try {
      const data = await api.getRightsHistory(projectId);
      setRightsHistory(data.history || []);
    } catch (err) {
      console.error('Failed to load rights audit history:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRight) return;
    try {
      await api.updateRight(projectId, editingRight.id, {
        ownership_percentage: Number(editingRight.ownership_percentage),
        role: editingRight.role,
        territory: editingRight.territory,
        duration: editingRight.duration,
        exclusivity: editingRight.exclusivity,
        revenue_splits: editingRight.revenue_splits,
        notes: editingRight.notes
      });
      setEditingRight(null);
      loadRights();
    } catch (err: any) {
      alert(err.message || 'Failed to update rights record');
    }
  };

  const togglePermission = (permId: string) => {
    if (permissions.includes(permId)) {
      setPermissions(permissions.filter((p) => p !== permId));
    } else {
      setPermissions([...permissions, permId]);
    }
  };

  const handleSelectMember = (memberId: string) => {
    setUserId(memberId);
    const m = members.find((x) => x.user_id === memberId);
    if (m) {
      setContributorName(m.name);
      setRole(m.project_role || m.contribution_area || 'Creative Contributor');
    }
  };

  // Distinct assets list
  const assetNames = Array.from(new Set(rights.map((r) => r.asset_name || 'Project IP')));
  const filteredRights = rights.filter((r) => {
    if (activeAssetFilter === 'ALL') return true;
    return (r.asset_name || 'Project IP') === activeAssetFilter;
  });

  return (
    <div className="space-y-6">
      {/* Tool Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-[2px] border-black pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-black font-bold">02 : RIGHTS</span>
            <span className="font-mono text-[10px] text-black/60 font-bold uppercase">
              OWNERSHIP, PERMISSIONS, LICENSING &amp; REVENUE ALLOCATIONS
            </span>
          </div>
          <h2 className="font-display font-black text-2xl sm:text-3xl text-black mt-1">
            STRUCTURED RIGHTS LEDGER
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setHistoryModalOpen(true);
              loadHistory();
            }}
            className="py-2 px-3 bg-white hover:bg-black hover:text-white border-[2px] border-black text-black font-mono text-xs font-bold uppercase flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <History className="w-3.5 h-3.5" />
            <span>AUDIT TRAIL</span>
          </button>

          <button
            onClick={handleExportRightsCsv}
            disabled={rights.length === 0}
            className="py-2 px-3 bg-white hover:bg-black hover:text-white border-[2px] border-black text-black font-mono text-xs font-bold uppercase flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5" />
            <span>EXPORT CSV</span>
          </button>

          <button
            onClick={handleExportRightsDossier}
            disabled={rights.length === 0}
            className="py-2 px-3 bg-white hover:bg-black hover:text-white border-[2px] border-black text-black font-mono text-xs font-bold uppercase flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            title="Download formatted text/markdown rights dossier"
          >
            <Download className="w-3.5 h-3.5" />
            <span>EXPORT DOSSIER</span>
          </button>

          {userRole === 'owner' && (
            <button
              onClick={() => setCreateModal(true)}
              className="btn-editorial text-xs px-4 py-2 flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ RECORD RIGHTS / SPLIT</span>
            </button>
          )}

          {!isFocusMode && (
            <button
              onClick={onEnterFocus}
              className="btn-editorial text-xs px-3 py-2 flex items-center gap-1.5"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>FOCUS</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. SUB-VIEW TABS */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-[2px] border-black pb-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            onClick={() => setActiveTab('ledger')}
            className={`font-mono text-xs px-3.5 py-1.5 border-[2px] border-black transition-all uppercase whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'ledger'
                ? 'bg-black text-white font-bold shadow-[2px_2px_0px_#000]'
                : 'bg-[#fbf6f0] text-black hover:bg-white'
            }`}
          >
            <PieChart className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>RIGHTS &amp; OWNERSHIP LEDGER ({rights.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('slip_sheets')}
            className={`font-mono text-xs px-3.5 py-1.5 border-[2px] border-black transition-all uppercase whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'slip_sheets'
                ? 'bg-black text-white font-bold shadow-[2px_2px_0px_#722F37]'
                : 'bg-[#fbf6f0] text-black hover:bg-white'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#722F37]" />
            <span>AUTOMATED SLIP SHEETS &amp; TIME-STAMPED IP ({slipSheets.length})</span>
          </button>
        </div>

        {activeTab === 'slip_sheets' ? (
          <div className="flex items-center gap-2">
            <button
              onClick={handleStampAllRights}
              disabled={rights.length === 0}
              className="py-1.5 px-3 bg-[#fbf6f0] hover:bg-black hover:text-white border border-black font-mono text-[10px] uppercase font-bold text-black flex items-center gap-1 cursor-pointer transition-colors shadow-[1px_1px_0px_#000] disabled:opacity-40"
              title="Automatically time-stamp all rights records in the ledger"
            >
              <Sparkles className="w-3 h-3 text-[#722F37]" />
              <span>TIME-STAMP ALL RIGHTS</span>
            </button>

            <button
              onClick={handleExportAllSlipSheets}
              disabled={slipSheets.length === 0}
              className="py-1.5 px-3 bg-white hover:bg-black hover:text-white border border-black font-mono text-[10px] uppercase font-bold text-black flex items-center gap-1 cursor-pointer transition-colors shadow-[1px_1px_0px_#000] disabled:opacity-40"
              title="Export all sealed slip sheets as markdown dossier"
            >
              <Download className="w-3 h-3" />
              <span>EXPORT ALL (.MD)</span>
            </button>

            <button
              onClick={() => setCreateSlipModal(true)}
              className="px-3.5 py-1.5 bg-[#722F37] hover:bg-[#58111A] text-white border border-black font-mono text-[10px] uppercase font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-[1px_1px_0px_#000]"
            >
              <Plus className="w-3 h-3" />
              <span>+ ISSUE SLIP SHEET</span>
            </button>
          </div>
        ) : null}
      </div>

      {/* TAB 1: RIGHTS & OWNERSHIP LEDGER */}
      {activeTab === 'ledger' && (
        <div className="space-y-6">
      <div className="border-[2px] border-black bg-[#fbf6f0] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-[2px_2px_0px_0px_#000]">
        <div>
          <span className="font-mono text-[10px] text-black/60 uppercase font-bold tracking-wider">
            RIGHTS ARCHITECTURE
          </span>
          <p className="font-fun text-sm text-black font-bold">
            Asset-level ownership % and commercial revenue % are distinct allocations.
          </p>
          <p className="font-fun text-xs text-black/75">
            Rights feed directly into 03 AGREEMENT covenants, 08 MONEY waterfall payouts, and 09 DISTRIBUTION license validations.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right">
            <span className="font-mono text-[10px] text-black/60 uppercase block">
              TOTAL EQUITY RECORDED
            </span>
            <span className="font-mono text-xl font-black text-black">
              {totalPercentage}%
            </span>
          </div>
          <div className="w-16 h-4 bg-white border border-black overflow-hidden flex">
            <div
              className={`h-full ${
                totalPercentage === 100
                  ? 'bg-[#2D7A4C]'
                  : totalPercentage > 100
                  ? 'bg-[#C84B31]'
                  : 'bg-black'
              }`}
              style={{ width: `${Math.min(totalPercentage, 100)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Calculation & Allocation Validation Banner */}
      {totalPercentage > 100 ? (
        <div className="p-3 bg-black border-2 border-black text-white font-mono text-xs font-bold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[#C84B31] shrink-0" />
          <span>ERROR: TOTAL IP OWNERSHIP ALLOCATION EXCEEDS 100% ({totalPercentage}%). REVISE LEDGER TO VALIDATE.</span>
        </div>
      ) : totalPercentage < 100 ? (
        <div className="p-3 bg-[#fbf6f0] border-2 border-black text-black font-mono text-xs flex items-center justify-between shadow-[2px_2px_0px_#000]">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-black" />
            <span className="font-bold">ALLOCATION INCOMPLETE : {(100 - totalPercentage).toFixed(1)}% REMAINS UNASSIGNED.</span>
          </div>
          <span className="text-[10px] text-black/60 font-bold uppercase">ALLOCATED: {totalPercentage}% / 100%</span>
        </div>
      ) : (
        <div className="p-3 bg-[#2D7A4C]/15 border-2 border-[#2D7A4C] text-[#2D7A4C] font-mono text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>EQUITY FULLY ALLOCATED (100.0%) : ALL PARTICIPATING OWNERSHIP CONFIRMED.</span>
        </div>
      )}

      {/* Expiring / Third-Party Licensing Alerts */}
      {rights.some((r) => r.license_expiry_date) && (
        <div className="p-3.5 bg-[#fff5f5] border-[2px] border-[#C84B31] shadow-[2px_2px_0px_#000] space-y-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#C84B31]" />
            <span className="font-mono text-xs font-bold uppercase text-[#C84B31]">
              THIRD-PARTY LICENSING EXPIRATION SCHEDULE
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
            {rights
              .filter((r) => r.license_expiry_date)
              .map((r) => (
                <div key={r.id} className="p-2 bg-white border border-[#C84B31]/40 text-xs font-mono">
                  <div className="flex items-center justify-between mb-1">
                    <strong className="text-black truncate">{r.asset_name}</strong>
                    <span className="text-[#C84B31] font-bold">{r.license_expiry_date}</span>
                  </div>
                  <div className="text-[10px] text-black/60 truncate">
                    Attribution: {r.source_attribution || r.contributor_name}
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Asset Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b-[2px] border-black pb-2">
        <span className="font-mono text-[10px] uppercase font-bold text-black/60 mr-2 flex items-center gap-1">
          <Layers className="w-3 h-3 text-black" />
          ASSET LEDGER:
        </span>
        <button
          onClick={() => setActiveAssetFilter('ALL')}
          className={`px-3 py-1 font-mono text-[10px] uppercase font-bold border border-black transition-colors cursor-pointer ${
            activeAssetFilter === 'ALL'
              ? 'bg-black text-white'
              : 'bg-[#fbf6f0] text-black hover:bg-white'
          }`}
        >
          ALL ASSETS ({rights.length})
        </button>
        {assetNames.map((an) => (
          <button
            key={an}
            onClick={() => setActiveAssetFilter(an)}
            className={`px-3 py-1 font-mono text-[10px] uppercase font-bold border border-black transition-colors cursor-pointer ${
              activeAssetFilter === an
                ? 'bg-black text-white'
                : 'bg-[#fbf6f0] text-black hover:bg-white'
            }`}
          >
            {an}
          </button>
        ))}
      </div>

      {/* Rights Records Table / Cards */}
      {filteredRights.length === 0 ? (
        <div className="p-8 text-center border-[2px] border-dashed border-black/30 bg-[#fbf6f0] space-y-2">
          <p className="font-fun text-sm text-black/70">
            No rights entries logged for this asset yet.
          </p>
          {userRole === 'owner' && (
            <button
              onClick={() => setCreateModal(true)}
              className="btn-editorial text-xs px-4 py-2 cursor-pointer mt-1"
            >
              + RECORD FIRST RIGHT / SPLIT
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredRights.map((r) => {
            const revSplits = r.revenue_splits || {};
            const perms = r.permissions || ['reproduce', 'distribute'];

            return (
              <div
                key={r.id}
                className="border-[2px] border-black bg-white p-5 shadow-[2px_2px_0px_0px_#000] space-y-4"
              >
                {/* Header row: Contributor + Asset Name + Ownership */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-black/15 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 bg-black text-white font-mono text-[10px] uppercase font-bold">
                      {r.asset_type || 'Creative Asset'}
                    </span>
                    {r.ip_classification === 'third_party_licensed' ? (
                      <span className="px-2 py-0.5 bg-[#C84B31] text-white font-mono text-[9px] uppercase font-bold">
                        THIRD-PARTY LICENSED
                      </span>
                    ) : r.ip_classification === 'background' || r.is_background_ip ? (
                      <span className="px-2 py-0.5 bg-black/30 text-black font-mono text-[9px] uppercase font-bold">
                        BACKGROUND IP
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 bg-[#2D7A4C] text-white font-mono text-[9px] uppercase font-bold">
                        NEW PROJECT WORK
                      </span>
                    )}
                    <div>
                      <h4 className="font-fun font-bold text-lg text-black leading-tight">
                        {r.contributor_name}
                      </h4>
                      <span className="font-mono text-xs text-black/60">
                        {r.role} &middot; Asset: <strong>{r.asset_name || 'Project IP'}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <span className="font-mono text-[9px] uppercase text-black/50 block font-bold">
                        IP OWNERSHIP
                      </span>
                      <span className="font-mono text-xl font-black text-black">
                        {r.ownership_percentage}%
                      </span>
                    </div>

                    <button
                      onClick={() => handleStampRight(r.id)}
                      className="py-1 px-2.5 bg-[#FFFDF9] hover:bg-[#722F37] hover:text-white border border-black font-mono text-[9px] uppercase font-bold text-black flex items-center gap-1 cursor-pointer transition-colors shadow-[1px_1px_0px_#000]"
                      title="Generate or view cryptographic time-stamped IP slip sheet"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-[#722F37] group-hover:text-white" />
                      <span>SLIP SHEET</span>
                    </button>

                    {userRole === 'owner' && (
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => setEditingRight(r)}
                          className="p-1.5 text-black/60 hover:text-black hover:bg-black hover:text-white border border-black/30 hover:border-black cursor-pointer transition-colors"
                          title="Edit Rights Entry"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(r.id)}
                          className="p-1.5 text-black/40 hover:text-[#C84B31] border border-black/20 hover:border-black cursor-pointer transition-colors"
                          title="Delete Rights Entry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Grid: Permissions, Terms, Revenue Splits */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-mono">
                  {/* Column 1: Permissions */}
                  <div className="bg-[#fbf6f0] p-3 border border-black/15 space-y-2">
                    <span className="font-bold text-[9px] text-black/60 uppercase block">
                      AUTHORIZED PERMISSIONS:
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {perms.map((p) => (
                        <span
                          key={p}
                          className="px-1.5 py-0.5 bg-white border border-black/40 text-[9px] uppercase text-black font-bold"
                        >
                          {p}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Column 2: Licensing Terms */}
                  <div className="bg-[#fbf6f0] p-3 border border-black/15 space-y-1.5">
                    <span className="font-bold text-[9px] text-black/60 uppercase block">
                      LICENSING PARAMETERS:
                    </span>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-black/60">Territory:</span>
                      <span className="font-bold text-black">{r.territory || 'Worldwide'}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-black/60">Duration:</span>
                      <span className="font-bold text-black">{r.duration || 'Perpetual'}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-black/60">Exclusivity:</span>
                      <span className="font-bold uppercase text-black">
                        {r.exclusivity || 'non-exclusive'}
                      </span>
                    </div>
                    {r.approval_requirements && (
                      <div className="pt-1 text-[10px] text-black/75">
                        Req: {r.approval_requirements}
                      </div>
                    )}
                    {r.source_attribution && (
                      <div className="pt-1 border-t border-black/10 flex items-center justify-between text-[10px]">
                        <span className="text-black/60">Source/Attribution:</span>
                        <span className="font-bold text-black truncate max-w-[130px]">{r.source_attribution}</span>
                      </div>
                    )}
                    {r.external_license_url && (
                      <div className="pt-1 border-t border-black/10 flex items-center justify-between text-[10px]">
                        <span className="text-black/60">License Doc:</span>
                        <a
                          href={r.external_license_url}
                          target="_blank"
                          rel="noreferrer"
                          className="font-bold text-black underline truncate max-w-[130px]"
                        >
                          View Document &rarr;
                        </a>
                      </div>
                    )}
                    {r.license_expiry_date && (
                      <div className="pt-1 border-t border-black/10 flex items-center justify-between text-[10px]">
                        <span className="text-black/60">Expires:</span>
                        <span className="font-bold text-[#C84B31]">{r.license_expiry_date}</span>
                      </div>
                    )}
                  </div>

                  {/* Column 3: Commercial Revenue Splits */}
                  <div className="bg-[#fbf6f0] p-3 border border-black/15 space-y-1.5">
                    <span className="font-bold text-[9px] text-black/60 uppercase block">
                      REVENUE TYPE SPLITS:
                    </span>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-black/60">Streaming / Direct:</span>
                      <span className="font-bold text-black">
                        {revSplits.streaming !== undefined ? revSplits.streaming : r.ownership_percentage}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-black/60">Sync / Placement:</span>
                      <span className="font-bold text-black">
                        {revSplits.sync !== undefined ? revSplits.sync : r.ownership_percentage}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-black/60">Third-Party Licensing:</span>
                      <span className="font-bold text-black">
                        {revSplits.licensing !== undefined ? revSplits.licensing : r.ownership_percentage}%
                      </span>
                    </div>
                  </div>
                </div>

                {/* Additional Notes or Restrictions */}
                {(r.restrictions || r.rights_details || r.notes) && (
                  <div className="pt-2 border-t border-black/10 font-fun text-xs text-black/75 space-y-1">
                    {r.restrictions && (
                      <p>
                        <strong>Restrictions:</strong> {r.restrictions}
                      </p>
                    )}
                    {r.rights_details && <p>{r.rights_details}</p>}
                    {r.notes && <p className="italic text-black/60">{r.notes}</p>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      </div>
      )}

      {/* TAB 2: AUTOMATED SLIP SHEETS & TIME-STAMPED IP PROTECTION */}
      {activeTab === 'slip_sheets' && (
        <div className="space-y-6">
          {/* Architecture Banner */}
          <div className="border-[2px] border-black bg-[#fbf6f0] p-5 shadow-[3px_3px_0px_#000] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] text-white bg-[#722F37] px-2 py-0.5 uppercase font-bold">
                  CRYPTOGRAPHIC PROOF OF EXISTENCE
                </span>
                <span className="font-mono text-[10px] text-black/60 font-bold uppercase">
                  BERNE CONVENTION &bull; WIPO COPYRIGHT TREATY
                </span>
              </div>
              <h3 className="font-display font-black text-xl text-black">
                Automated Slip Sheets &amp; Time-Stamped IP Protection
              </h3>
              <p className="font-serif italic text-xs text-black/75 max-w-2xl">
                Every creative draft, screenplay, stem package, master recording, and ownership split can be cryptographically sealed with an immutable SHA-256 fingerprint, ISO UTC timestamp, and official provenance slip sheet.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="text-right border-r border-black/20 pr-3">
                <span className="font-mono text-[9px] uppercase text-black/50 block font-bold">
                  SEALED SLIP SHEETS
                </span>
                <span className="font-mono text-2xl font-black text-[#722F37]">
                  {slipSheets.length}
                </span>
              </div>
              <div>
                <span className="font-mono text-[9px] uppercase text-black/50 block font-bold">
                  DIGITAL DIGEST
                </span>
                <span className="font-mono text-xs font-bold text-black flex items-center gap-1">
                  <Lock className="w-3 h-3 text-green-700" />
                  <span>SHA-256</span>
                </span>
              </div>
            </div>
          </div>

          {/* Interactive Provenance Verifier Bar */}
          <div className="border-[2px] border-black bg-white p-4 shadow-[2px_2px_0px_#000] space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase font-bold text-black flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5 text-[#722F37]" />
                <span>CRYPTOGRAPHIC REGISTRY VERIFIER (VERIFY ANY SLIP SHEET OR SHA-256 FINGERPRINT)</span>
              </span>
              <span className="font-mono text-[9px] text-black/50">
                Publicly verifiable audit record
              </span>
            </div>

            <form onSubmit={handleVerifyQuery} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={verifyingQuery}
                onChange={(e) => setVerifyingQuery(e.target.value)}
                placeholder="Enter Slip Sheet Serial (e.g. WV-SLIP-2026-9A4B-8812) or 64-char SHA-256 digest..."
                className="flex-1 p-2.5 bg-[#fbf6f0] border-[1.5px] border-black font-mono text-xs text-black focus:outline-none focus:bg-white"
              />
              <button
                type="submit"
                disabled={verifying || !verifyingQuery.trim()}
                className="px-4 py-2 bg-black text-white hover:bg-zinc-800 font-mono text-xs uppercase font-bold border border-black cursor-pointer transition-colors disabled:opacity-40"
              >
                {verifying ? 'VERIFYING...' : 'VERIFY PROVENANCE'}
              </button>
            </form>

            {/* Verification Result Output */}
            {verificationResult && (
              <div
                className={`p-3 border-[1.5px] font-mono text-xs space-y-1.5 animate-editorial-fade ${
                  verificationResult.verified
                    ? 'bg-green-50/80 border-green-800 text-green-900'
                    : 'bg-red-50/80 border-red-800 text-red-900'
                }`}
              >
                {verificationResult.verified ? (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-green-700" />
                        <span>VERIFIED AUTHENTIC IP RECORD &bull; {verificationResult.record.serial_number}</span>
                      </span>
                      <button
                        onClick={() => setViewingSlipSheet(verificationResult.record)}
                        className="px-2 py-0.5 bg-green-800 text-white font-mono text-[9px] uppercase font-bold hover:bg-green-900 cursor-pointer"
                      >
                        VIEW FULL SLIP SHEET ⤢
                      </button>
                    </div>
                    <p className="text-[11px]">
                      Work: <strong>{verificationResult.record.title}</strong> ({verificationResult.record.asset_type}) &bull; Creator: <strong>{verificationResult.record.creator_name}</strong> &bull; Registered: {new Date(verificationResult.record.timestamp_iso).toUTCString()}
                    </p>
                    <p className="text-[10px] opacity-75 break-all">
                      SHA-256: {verificationResult.record.fingerprint_sha256}
                    </p>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
                    <span>{verificationResult.message || 'No registered record found matching this query.'}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Slip Sheets List */}
          {loadingSlipSheets ? (
            <div className="p-12 text-center font-mono text-xs text-black/60 animate-pulse">
              SYNCING WITH CRYPTOGRAPHIC IP REGISTRY...
            </div>
          ) : slipSheets.length === 0 ? (
            <div className="p-12 text-center border-[2px] border-dashed border-black/30 bg-[#fbf6f0] space-y-3">
              <Shield className="w-8 h-8 text-black/40 mx-auto" />
              <p className="font-fun font-bold text-base text-black">
                No time-stamped IP slip sheets registered yet.
              </p>
              <p className="font-fun text-xs text-black/70 max-w-md mx-auto">
                Generate your first official Slip Sheet for any rights record, screenplay, master audio file, or DAW project to create an immutable proof of prior art.
              </p>
              <div className="pt-2 flex items-center justify-center gap-3">
                <button
                  onClick={handleStampAllRights}
                  disabled={rights.length === 0}
                  className="btn-editorial text-xs px-4 py-2 flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#722F37]" />
                  <span>TIME-STAMP ALL RIGHTS RECORDS</span>
                </button>
                <button
                  onClick={() => setCreateSlipModal(true)}
                  className="px-4 py-2 bg-[#722F37] hover:bg-[#58111A] text-white border border-black font-mono text-xs uppercase font-bold flex items-center gap-1.5 cursor-pointer shadow-[2px_2px_0px_#000]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ ISSUE NEW SLIP SHEET</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {slipSheets.map((s) => (
                <div
                  key={s.id}
                  className="bg-white border-[2px] border-black p-5 shadow-[3px_3px_0px_#000] space-y-4 hover:border-[#722F37] transition-all group flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    {/* Top Row: Serial + Status Stamp */}
                    <div className="flex items-center justify-between gap-2 border-b border-black/15 pb-2.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-black">
                          {s.serial_number}
                        </span>
                        <button
                          onClick={() => handleCopyText(s.serial_number, s.id + '-serial')}
                          className="p-1 hover:bg-black hover:text-white transition-colors cursor-pointer"
                          title="Copy Serial Number"
                        >
                          {copiedId === s.id + '-serial' ? <Check className="w-3 h-3 text-green-700" /> : <Copy className="w-3 h-3 text-black/50" />}
                        </button>
                      </div>

                      <span className="px-2 py-0.5 bg-black text-white font-mono text-[9px] uppercase font-bold flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3 text-[#D4AF37]" />
                        <span>SEALED</span>
                      </span>
                    </div>

                    {/* Title + Metadata */}
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="px-1.5 py-0.5 bg-[#fbf6f0] border border-black/20 text-black font-mono text-[9px] uppercase font-bold">
                          {s.asset_type}
                        </span>
                        <span className="px-1.5 py-0.5 bg-black/5 text-black font-mono text-[9px] uppercase">
                          FROM {s.source_module.toUpperCase()}
                        </span>
                      </div>

                      <h4 className="font-fun font-bold text-base text-black group-hover:text-[#722F37] transition-colors leading-snug">
                        {s.title}
                      </h4>

                      <p className="font-mono text-xs text-black/70 mt-1">
                        {s.creator_name} ({s.creator_role || 'Creator'}) &bull; <strong className="text-black">{s.ownership_percentage}% Equity</strong>
                      </p>
                    </div>

                    {/* Timestamp & SHA-256 */}
                    <div className="bg-[#fbf6f0] p-2.5 border border-black/15 space-y-1.5 font-mono text-[10px]">
                      <div className="flex items-center justify-between text-black/60">
                        <span>DEPOSITED (UTC):</span>
                        <span className="text-black font-bold">{new Date(s.timestamp_iso).toUTCString()}</span>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-black/10">
                        <span className="truncate text-black/80 font-mono text-[9px]">
                          SHA-256: {s.fingerprint_sha256.slice(0, 24)}...
                        </span>
                        <button
                          onClick={() => handleCopyText(s.fingerprint_sha256, s.id + '-hash')}
                          className="p-1 hover:bg-black hover:text-white shrink-0 transition-colors cursor-pointer"
                          title="Copy Full SHA-256 Hash"
                        >
                          {copiedId === s.id + '-hash' ? <Check className="w-3 h-3 text-green-700" /> : <Copy className="w-3 h-3 text-black/50" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Actions Row */}
                  <div className="pt-3 border-t border-black/15 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setViewingSlipSheet(s)}
                        className="px-3 py-1.5 bg-black hover:bg-zinc-800 text-white font-mono text-[10px] uppercase font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                        title="View Full Slip Sheet Certificate"
                      >
                        <FileCheck className="w-3 h-3" />
                        <span>VIEW SLIP SHEET</span>
                      </button>

                      <button
                        onClick={() => {
                          setViewingSlipSheet(s);
                          setTimeout(() => window.print(), 300);
                        }}
                        className="p-1.5 bg-white hover:bg-black hover:text-white border border-black text-black cursor-pointer transition-colors"
                        title="Print Certificate"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {userRole === 'owner' && (
                      <button
                        onClick={() => handleDeleteSlipSheet(s.id)}
                        className="p-1.5 text-black/40 hover:text-[#C84B31] border border-black/15 hover:border-black cursor-pointer transition-colors"
                        title="Unlink Slip Sheet"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CREATE RIGHTS / SPLIT RECORD MODAL */}
      {createModal && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-[#fbf6f0] border-[2.5px] border-black p-6 space-y-5 max-h-[90vh] overflow-y-auto shadow-[4px_4px_0px_0px_#000]">
            <div className="flex items-center justify-between border-b-[2px] border-black pb-3">
              <div>
                <span className="font-mono text-[10px] text-black font-bold uppercase">
                  RECORD RIGHTS &middot; ASSET LEDGER
                </span>
                <h3 className="font-fun font-bold text-xl text-black">
                  New Asset Rights &amp; Revenue Allocation
                </h3>
              </div>
              <button
                onClick={() => setCreateModal(false)}
                className="p-1 hover:bg-black hover:text-white border border-black cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              {/* Contributor selection */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Select Confirmed Crew Member
                  </label>
                  <select
                    value={userId}
                    onChange={(e) => handleSelectMember(e.target.value)}
                    className="w-full p-2.5 bg-white border-[2px] border-black font-fun text-sm text-black focus:outline-none"
                  >
                    <option value="">-- Choose collaborator or enter custom --</option>
                    {members.map((m) => (
                      <option key={m.user_id} value={m.user_id}>
                        {m.name} ({m.project_role || m.contribution_area})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Contributor Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={contributorName}
                    onChange={(e) => setContributorName(e.target.value)}
                    className="w-full p-2.5 bg-white border-[2px] border-black font-fun text-sm text-black focus:outline-none"
                    placeholder="Legal or professional name"
                  />
                </div>
              </div>

              {/* Asset and Role */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Asset Type *
                  </label>
                  <select
                    value={assetType}
                    onChange={(e) => setAssetType(e.target.value)}
                    className="w-full p-2.5 bg-white border-[2px] border-black font-fun text-sm text-black focus:outline-none"
                  >
                    {ASSET_TYPES.map((at) => (
                      <option key={at} value={at}>
                        {at}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Asset Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={assetName}
                    onChange={(e) => setAssetName(e.target.value)}
                    className="w-full p-2.5 bg-white border-[2px] border-black font-fun text-sm text-black focus:outline-none"
                    placeholder="e.g. Master Recording, Screenplay"
                  />
                </div>

                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    IP Ownership % *
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    required
                    value={ownershipPercentage}
                    onChange={(e) => setOwnershipPercentage(e.target.value)}
                    className="w-full p-2.5 bg-white border-[2px] border-black font-mono text-sm text-black focus:outline-none"
                    placeholder="e.g. 50"
                  />
                </div>
              </div>

              {/* IP Classification */}
              <div className="p-3 bg-white border border-black/20 space-y-3">
                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Intellectual Property Classification *
                  </label>
                  <select
                    value={ipClassification}
                    onChange={(e: any) => setIpClassification(e.target.value)}
                    className="w-full p-2 bg-[#fbf6f0] border-[2px] border-black font-fun text-xs text-black focus:outline-none"
                  >
                    <option value="new_work">Original Work Created for Project</option>
                    <option value="background">Background IP Contributed by Creator</option>
                    <option value="third_party_licensed">Third-Party Licensed Asset (Music, Footage, Stock, Sample)</option>
                  </select>
                </div>

                {ipClassification === 'third_party_licensed' && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-black/10">
                    <div>
                      <label className="block font-mono text-[10px] uppercase font-bold text-black mb-0.5">
                        Licensor / Source Attribution *
                      </label>
                      <input
                        type="text"
                        value={sourceAttribution}
                        onChange={(e) => setSourceAttribution(e.target.value)}
                        className="w-full p-1.5 bg-[#fbf6f0] border border-black font-fun text-xs"
                        placeholder="e.g. Getty Images, Record Label"
                      />
                    </div>
                    <div>
                      <label className="block font-mono text-[10px] uppercase font-bold text-black mb-0.5">
                        License Document URL
                      </label>
                      <input
                        type="text"
                        value={externalLicenseUrl}
                        onChange={(e) => setExternalLicenseUrl(e.target.value)}
                        className="w-full p-1.5 bg-[#fbf6f0] border border-black font-fun text-xs"
                        placeholder="https://... (Agreement / Proof)"
                      />
                    </div>
                    <div>
                      <label className="block font-mono text-[10px] uppercase font-bold text-black mb-0.5">
                        License Expiry / Renewal Date
                      </label>
                      <input
                        type="date"
                        value={licenseExpiryDate}
                        onChange={(e) => setLicenseExpiryDate(e.target.value)}
                        className="w-full p-1.5 bg-[#fbf6f0] border border-black font-mono text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Permissions Matrix */}
              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1.5">
                  Rights &amp; Permissions Granted
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {PERMISSION_OPTIONS.map((po) => {
                    const isChecked = permissions.includes(po.id);
                    return (
                      <button
                        type="button"
                        key={po.id}
                        onClick={() => togglePermission(po.id)}
                        className={`p-2 border border-black font-mono text-xs text-left flex items-center justify-between cursor-pointer ${
                          isChecked ? 'bg-black text-white' : 'bg-white text-black hover:bg-[#f3eae4]'
                        }`}
                      >
                        <span>{po.label}</span>
                        {isChecked && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Territory, Duration, Exclusivity */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Territory
                  </label>
                  <input
                    type="text"
                    value={territory}
                    onChange={(e) => setTerritory(e.target.value)}
                    className="w-full p-2 bg-white border-[2px] border-black font-fun text-xs text-black focus:outline-none"
                    placeholder="e.g. Worldwide, India only"
                  />
                </div>
                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Duration / Term
                  </label>
                  <input
                    type="text"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    className="w-full p-2 bg-white border-[2px] border-black font-fun text-xs text-black focus:outline-none"
                    placeholder="e.g. Perpetual, 5 Years"
                  />
                </div>
                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Exclusivity
                  </label>
                  <select
                    value={exclusivity}
                    onChange={(e) => setExclusivity(e.target.value as any)}
                    className="w-full p-2 bg-white border-[2px] border-black font-fun text-xs text-black focus:outline-none"
                  >
                    <option value="non-exclusive">Non-Exclusive</option>
                    <option value="exclusive">Exclusive</option>
                  </select>
                </div>
              </div>

              {/* Revenue Splits by Type */}
              <div className="border border-black/20 bg-white p-3 space-y-2">
                <span className="font-mono text-[10px] text-black/60 uppercase font-bold block">
                  Commercial Revenue Splits by Stream (May differ from IP %)
                </span>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block font-mono text-[10px] uppercase font-bold text-black mb-0.5">
                      Streaming %
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={streamingSplit}
                      onChange={(e) => setStreamingSplit(e.target.value)}
                      className="w-full p-1.5 bg-[#fbf6f0] border border-black font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase font-bold text-black mb-0.5">
                      Sync %
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={syncSplit}
                      onChange={(e) => setSyncSplit(e.target.value)}
                      className="w-full p-1.5 bg-[#fbf6f0] border border-black font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase font-bold text-black mb-0.5">
                      Licensing %
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={licensingSplit}
                      onChange={(e) => setLicensingSplit(e.target.value)}
                      className="w-full p-1.5 bg-[#fbf6f0] border border-black font-mono text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Restrictions and Approval Requirements */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Restrictions / Reserved Rights
                  </label>
                  <input
                    type="text"
                    value={restrictions}
                    onChange={(e) => setRestrictions(e.target.value)}
                    className="w-full p-2 bg-white border-[2px] border-black font-fun text-xs text-black focus:outline-none"
                    placeholder="e.g. No political advertisements, theatrical only"
                  />
                </div>
                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Approval Requirements
                  </label>
                  <input
                    type="text"
                    value={approvalRequirements}
                    onChange={(e) => setApprovalRequirements(e.target.value)}
                    className="w-full p-2 bg-white border-[2px] border-black font-fun text-xs text-black focus:outline-none"
                    placeholder="e.g. Director approval required for any sync license"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-black/15">
                <button
                  type="button"
                  onClick={() => setCreateModal(false)}
                  className="px-4 py-2 border-[2px] border-black font-mono text-xs uppercase font-bold text-black hover:bg-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-editorial text-xs px-5 py-2 cursor-pointer font-bold"
                >
                  RECORD IN RIGHTS LEDGER
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT RIGHTS RECORD MODAL */}
      {editingRight && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-[#fbf6f0] border-[2.5px] border-black p-6 space-y-4 max-h-[90vh] overflow-y-auto shadow-[4px_4px_0px_#000]">
            <div className="flex items-center justify-between border-b-[2px] border-black pb-3">
              <div>
                <span className="font-mono text-[10px] text-black font-bold uppercase">
                  EDIT RIGHTS LEDGER ENTRY
                </span>
                <h3 className="font-fun font-bold text-xl text-black">
                  {editingRight.contributor_name} : {editingRight.asset_name}
                </h3>
              </div>
              <button
                onClick={() => setEditingRight(null)}
                className="p-1 hover:bg-black hover:text-white border border-black cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3">
              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                  IP Ownership % *
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  required
                  value={editingRight.ownership_percentage}
                  onChange={(e) => setEditingRight({ ...editingRight, ownership_percentage: parseFloat(e.target.value) || 0 })}
                  className="w-full p-2.5 bg-white border-[2px] border-black font-mono text-sm text-black focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                  Contributor Role *
                </label>
                <input
                  type="text"
                  required
                  value={editingRight.role}
                  onChange={(e) => setEditingRight({ ...editingRight, role: e.target.value })}
                  className="w-full p-2 bg-white border-[2px] border-black font-fun text-xs text-black focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Territory
                  </label>
                  <input
                    type="text"
                    value={editingRight.territory || 'Worldwide'}
                    onChange={(e) => setEditingRight({ ...editingRight, territory: e.target.value })}
                    className="w-full p-2 bg-white border-[2px] border-black font-fun text-xs text-black focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Duration
                  </label>
                  <input
                    type="text"
                    value={editingRight.duration || 'Perpetual'}
                    onChange={(e) => setEditingRight({ ...editingRight, duration: e.target.value })}
                    className="w-full p-2 bg-white border-[2px] border-black font-fun text-xs text-black focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                  Exclusivity
                </label>
                <select
                  value={editingRight.exclusivity || 'non-exclusive'}
                  onChange={(e) => setEditingRight({ ...editingRight, exclusivity: e.target.value as any })}
                  className="w-full p-2 bg-white border-[2px] border-black font-mono text-xs text-black focus:outline-none"
                >
                  <option value="non-exclusive">Non-Exclusive</option>
                  <option value="exclusive">Exclusive</option>
                </select>
              </div>

              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                  Notes / Terms
                </label>
                <textarea
                  rows={2}
                  value={editingRight.notes || ''}
                  onChange={(e) => setEditingRight({ ...editingRight, notes: e.target.value })}
                  className="w-full p-2 bg-white border-[2px] border-black font-fun text-xs text-black focus:outline-none resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-black/15">
                <button
                  type="button"
                  onClick={() => setEditingRight(null)}
                  className="px-4 py-2 border-[2px] border-black font-mono text-xs uppercase font-bold text-black hover:bg-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-editorial text-xs px-5 py-2 cursor-pointer font-bold"
                >
                  SAVE CHANGES ↗
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RIGHTS AUDIT TRAIL MODAL */}
      {historyModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-[#fbf6f0] border-[2.5px] border-black p-6 space-y-4 max-h-[85vh] flex flex-col shadow-[5px_5px_0px_#000]">
            <div className="flex items-center justify-between border-b-[2px] border-black pb-3">
              <div>
                <span className="font-mono text-[10px] text-black font-bold uppercase tracking-widest">
                  IMMUTABLE AUDIT TRAIL
                </span>
                <h3 className="font-fun font-bold text-xl text-black">
                  rights ledger revision history
                </h3>
              </div>
              <button
                onClick={() => setHistoryModalOpen(false)}
                className="p-1 hover:bg-black hover:text-white border border-black cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-black/15 min-h-[200px] max-h-[400px]">
              {loadingHistory ? (
                <div className="p-8 text-center font-mono text-xs text-black/60 animate-pulse">
                  FETCHING RIGHTS AUDIT TRAIL...
                </div>
              ) : rightsHistory.length === 0 ? (
                <div className="p-8 text-center font-fun italic text-xs text-black/60">
                  No previous revisions logged for this project's rights ledger.
                </div>
              ) : (
                rightsHistory.map((h) => (
                  <div key={h.id} className="p-3 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className="px-1.5 py-0.5 bg-black text-white font-bold uppercase">
                        REV #{h.version}
                      </span>
                      <span className="text-black/50">
                        {new Date(h.timestamp).toLocaleString()}
                      </span>
                    </div>
                    <p className="font-fun text-xs text-black font-bold">
                      {h.changes_summary}
                    </p>
                    <span className="font-mono text-[10px] text-black/60 block">
                      Recorded by: {h.changed_by}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ISSUE NEW SLIP SHEET / STAMP IP MODAL */}
      {createSlipModal && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-[#fbf6f0] border-[2.5px] border-black p-6 space-y-4 max-h-[90vh] overflow-y-auto shadow-[6px_6px_0px_#000]">
            <div className="flex items-center justify-between border-b-[2px] border-black pb-3">
              <div>
                <span className="font-mono text-[10px] uppercase font-bold text-[#722F37] tracking-wider">
                  CRYPTOGRAPHIC PROVENANCE &bull; PRIOR-ART REGISTRATION
                </span>
                <h3 className="font-display font-black text-xl text-black">
                  Issue Time-Stamped IP Slip Sheet
                </h3>
              </div>
              <button
                onClick={() => setCreateSlipModal(false)}
                className="p-1 hover:bg-black hover:text-white border border-black cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSlipSheet} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Work Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={slipTitle}
                    onChange={(e) => setSlipTitle(e.target.value)}
                    placeholder="e.g. Shooting Screenplay Draft 4, Theme Score"
                    className="w-full p-2.5 bg-white border-[2px] border-black font-fun text-sm text-black focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Creative Asset Classification *
                  </label>
                  <select
                    value={slipAssetType}
                    onChange={(e) => setSlipAssetType(e.target.value)}
                    className="w-full p-2.5 bg-white border-[2px] border-black font-fun text-sm text-black focus:outline-none"
                  >
                    {ASSET_TYPES.map((at) => (
                      <option key={at} value={at}>
                        {at}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Creator / Originator *
                  </label>
                  <input
                    type="text"
                    required
                    value={slipCreatorName}
                    onChange={(e) => setSlipCreatorName(e.target.value)}
                    placeholder="Full legal / artistic name"
                    className="w-full p-2.5 bg-white border-[2px] border-black font-fun text-sm text-black focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Creator Project Role
                  </label>
                  <input
                    type="text"
                    value={slipCreatorRole}
                    onChange={(e) => setSlipCreatorRole(e.target.value)}
                    placeholder="e.g. Director, Composer, DP"
                    className="w-full p-2.5 bg-white border-[2px] border-black font-fun text-sm text-black focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Equity Ownership %
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    value={slipOwnership}
                    onChange={(e) => setSlipOwnership(e.target.value)}
                    className="w-full p-2.5 bg-white border-[2px] border-black font-mono text-sm text-black focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Protected Territory
                  </label>
                  <input
                    type="text"
                    value={slipTerritory}
                    onChange={(e) => setSlipTerritory(e.target.value)}
                    placeholder="Worldwide, Europe, etc."
                    className="w-full p-2.5 bg-white border-[2px] border-black font-fun text-sm text-black focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Exclusivity
                  </label>
                  <select
                    value={slipExclusivity}
                    onChange={(e) => setSlipExclusivity(e.target.value as any)}
                    className="w-full p-2.5 bg-white border-[2px] border-black font-fun text-sm text-black focus:outline-none"
                  >
                    <option value="exclusive">Exclusive Registered Interest</option>
                    <option value="non-exclusive">Non-Exclusive License</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Associated File Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={slipFileName}
                    onChange={(e) => setSlipFileName(e.target.value)}
                    placeholder="e.g. Master_Draft_Final.pdf"
                    className="w-full p-2.5 bg-white border-[2px] border-black font-mono text-xs text-black focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    File Size / Footprint (Optional)
                  </label>
                  <input
                    type="text"
                    value={slipFileSize}
                    onChange={(e) => setSlipFileSize(e.target.value)}
                    placeholder="e.g. 24.5 MB"
                    className="w-full p-2.5 bg-white border-[2px] border-black font-mono text-xs text-black focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                  Permitted Usages
                </label>
                <div className="flex flex-wrap gap-2">
                  {PERMISSION_OPTIONS.map((p) => {
                    const checked = slipPermittedUses.includes(p.id);
                    return (
                      <button
                        type="button"
                        key={p.id}
                        onClick={() => {
                          if (checked) {
                            setSlipPermittedUses(slipPermittedUses.filter((x) => x !== p.id));
                          } else {
                            setSlipPermittedUses([...slipPermittedUses, p.id]);
                          }
                        }}
                        className={`px-2 py-1 font-mono text-[10px] uppercase font-bold border transition-colors cursor-pointer ${
                          checked
                            ? 'bg-black text-white border-black'
                            : 'bg-white text-black border-black/30 hover:border-black'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                  Provenance Notes &amp; Chain-of-Title Context
                </label>
                <textarea
                  rows={2}
                  value={slipNotes}
                  onChange={(e) => setSlipNotes(e.target.value)}
                  placeholder="Record historical notes, lab scan identifiers, or submission terms..."
                  className="w-full p-2.5 bg-white border-[2px] border-black font-fun text-xs text-black focus:outline-none resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-black/15">
                <button
                  type="button"
                  onClick={() => setCreateSlipModal(false)}
                  className="px-4 py-2 border-[2px] border-black font-mono text-xs uppercase font-bold text-black hover:bg-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#722F37] hover:bg-[#58111A] text-white border-[2px] border-black font-mono text-xs uppercase font-bold cursor-pointer shadow-[2px_2px_0px_#000]"
                >
                  TIME-STAMP IP &amp; ISSUE SLIP SHEET ↗
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW SLIP SHEET MODAL */}
      {viewingSlipSheet && (
        <SlipSheetModal
          slipSheet={viewingSlipSheet}
          projectTitle="WINDERVALE PROJECT"
          onClose={() => setViewingSlipSheet(null)}
        />
      )}

      {/* Legal consensus footnote */}
      <div className="border border-black/20 bg-[#fbf6f0] p-3 text-black/60 font-mono text-[10px] leading-relaxed">
        {disclaimer}
      </div>
    </div>
  );
};
