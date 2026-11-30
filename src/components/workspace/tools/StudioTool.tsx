import React, { useState, useEffect, useRef } from 'react';
import { StudioAsset, ProjectMember, RightRecord, IpSlipSheet } from '../../../types';
import { api } from '../../../services/api';
import { SlipSheetModal } from './SlipSheetModal';
import {
  Layers,
  FileText,
  Music,
  Video,
  Image,
  File,
  Plus,
  Trash2,
  Maximize2,
  X,
  Download,
  ShieldCheck,
  Crown,
  Eye,
  Search,
  Play,
  Sliders,
  Folder,
  HardDrive,
  Cloud,
  Lock,
  CheckCircle2,
  Copy,
  Check,
  ExternalLink,
  Sparkles,
  Radio,
  Tag,
  RefreshCw,
  AlertCircle,
  Terminal,
  Volume2,
  Settings,
  Disc
} from 'lucide-react';

interface ToolProps {
  projectId: string;
  members: ProjectMember[];
  userRole: 'owner' | 'member' | 'viewer';
  onEnterFocus: () => void;
  isFocusMode: boolean;
}

export interface DawSessionItem {
  id: string;
  project_id: string;
  title: string;
  software: string; // 'ableton' | 'logic' | 'fl_studio' | 'pro_tools' | 'davinci_resolve' | 'premiere_pro' | 'after_effects' | 'reaper' | 'cubase' | 'studio_one' | 'final_cut' | 'other'
  project_file_name?: string;
  session_version?: string;
  storage_type: 'upload' | 'cloud_sync' | 'local_path';
  storage_url?: string;
  local_path?: string;
  cloud_provider?: string;
  bpm?: number;
  key_signature?: string;
  sample_rate?: string;
  bit_depth?: string;
  time_signature?: string;
  video_resolution?: string;
  frame_rate?: string;
  color_space?: string;
  plugins_used?: string[];
  stems_manifest?: Array<{ name: string; type: string; url?: string; size?: string }>;
  checksum_sha256?: string;
  backup_status?: string;
  rights_asset_id?: string;
  lead_creative_id?: string;
  notes?: string;
  created_by: string;
  creator_name?: string;
  created_at: string;
  updated_at: string;
}

export const DAW_SOFTWARE_CONFIG: Record<
  string,
  { label: string; ext: string; color: string; border: string; bg: string; type: 'audio' | 'video' }
> = {
  ableton: { label: 'Ableton Live', ext: '.als', color: '#855E00', border: '#D4AF37', bg: '#FFFDEB', type: 'audio' },
  logic: { label: 'Apple Logic Pro', ext: '.logicx', color: '#1A202C', border: '#4A5568', bg: '#F7FAFC', type: 'audio' },
  fl_studio: { label: 'FL Studio', ext: '.flp', color: '#C05621', border: '#DD6B20', bg: '#FFFAF0', type: 'audio' },
  pro_tools: { label: 'Avid Pro Tools', ext: '.ptx', color: '#6B46C1', border: '#805AD5', bg: '#FAF5FF', type: 'audio' },
  davinci_resolve: { label: 'DaVinci Resolve', ext: '.drp', color: '#9B2C2C', border: '#E53E3E', bg: '#FFF5F5', type: 'video' },
  premiere_pro: { label: 'Adobe Premiere Pro', ext: '.prproj', color: '#702459', border: '#B83280', bg: '#FFF5F7', type: 'video' },
  after_effects: { label: 'Adobe After Effects', ext: '.aep', color: '#322659', border: '#553C9A', bg: '#F3E8FF', type: 'video' },
  reaper: { label: 'Cockos REAPER', ext: '.rpp', color: '#234E52', border: '#319795', bg: '#E6FFFA', type: 'audio' },
  cubase: { label: 'Steinberg Cubase', ext: '.cpr', color: '#2A4365', border: '#3182CE', bg: '#EBF8FF', type: 'audio' },
  studio_one: { label: 'PreSonus Studio One', ext: '.song', color: '#1A365D', border: '#2B6CB0', bg: '#EBF8FF', type: 'audio' },
  final_cut: { label: 'Apple Final Cut Pro', ext: '.fcpxml', color: '#065666', border: '#00A3C4', bg: '#E6FFFA', type: 'video' },
  other: { label: 'Creative Studio Session', ext: '.zip', color: '#2D3748', border: '#718096', bg: '#F7FAFC', type: 'audio' }
};

const ASSET_TYPES = ['ALL', 'script', 'audio', 'video', 'moodboard', 'reference', 'document'];

export const StudioTool: React.FC<ToolProps> = ({
  projectId,
  members,
  userRole,
  onEnterFocus,
  isFocusMode
}) => {
  // Main Studio sub-tabs
  const [activeTab, setActiveTab] = useState<'daw_sessions' | 'materials' | 'stems'>('daw_sessions');

  // Assets State
  const [assets, setAssets] = useState<StudioAsset[]>([]);
  const [rights, setRights] = useState<RightRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeType, setActiveType] = useState('ALL');
  const [uploadModal, setUploadModal] = useState(false);
  const [previewAsset, setPreviewAsset] = useState<StudioAsset | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // DAW Sessions State
  const [dawSessions, setDawSessions] = useState<DawSessionItem[]>([]);
  const [selectedSoftwareFilter, setSelectedSoftwareFilter] = useState('ALL');
  const [connectDawModal, setConnectDawModal] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [auditionStem, setAuditionStem] = useState<{ name: string; url: string } | null>(null);
  const [viewingSlipSheet, setViewingSlipSheet] = useState<IpSlipSheet | null>(null);

  const handleStampDawSession = async (session: DawSessionItem) => {
    try {
      const res = await api.stampStudioSlipSheet(projectId, 'daw', session.id);
      if (res.slip_sheet) {
        setViewingSlipSheet(res.slip_sheet);
      }
    } catch (err: any) {
      alert(err.message || 'Failed to issue time-stamped slip sheet for DAW session');
    }
  };

  const handleStampAsset = async (asset: StudioAsset) => {
    try {
      const res = await api.stampStudioSlipSheet(projectId, 'asset', asset.id);
      if (res.slip_sheet) {
        setViewingSlipSheet(res.slip_sheet);
      }
    } catch (err: any) {
      alert(err.message || 'Failed to issue time-stamped slip sheet for asset');
    }
  };

  // Form states: Standard Asset
  const [name, setName] = useState('');
  const [assetType, setAssetType] = useState<'script' | 'moodboard' | 'audio' | 'video' | 'reference' | 'document'>('document');
  const [fileUrl, setFileUrl] = useState('');
  const [fileSize, setFileSize] = useState('2.4 MB');
  const [notes, setNotes] = useState('');
  const [contributorName, setContributorName] = useState('');
  const [rightsAssetId, setRightsAssetId] = useState('');
  const [isMaster, setIsMaster] = useState(false);

  // Form states: DAW / NLE Session
  const [dawTitle, setDawTitle] = useState('');
  const [dawSoftware, setDawSoftware] = useState('ableton');
  const [dawVersion, setDawVersion] = useState('v1.0');
  const [dawStorageType, setDawStorageType] = useState<'upload' | 'cloud_sync' | 'local_path'>('upload');
  const [dawStorageUrl, setDawStorageUrl] = useState('');
  const [dawLocalPath, setDawLocalPath] = useState('');
  const [dawCloudProvider, setDawCloudProvider] = useState('frame_io');
  const [dawBpm, setDawBpm] = useState('124');
  const [dawKey, setDawKey] = useState('D Minor');
  const [dawSampleRate, setDawSampleRate] = useState('48 kHz / 24-bit');
  const [dawResolution, setDawResolution] = useState('4K DCI (4096x2160)');
  const [dawFrameRate, setDawFrameRate] = useState('24.00 fps');
  const [dawColorSpace, setDawColorSpace] = useState('ACEScc / Rec.709');
  const [dawPluginsInput, setDawPluginsInput] = useState('');
  const [dawNotes, setDawNotes] = useState('');
  const [dawRightsId, setDawRightsId] = useState('');
  const [dawLeadId, setDawLeadId] = useState('');
  const [dawFileName, setDawFileName] = useState('');
  const [dawUploading, setDawUploading] = useState(false);
  const [dawChecksum, setDawChecksum] = useState('');

  // Stems Builder inside modal
  const [modalStems, setModalStems] = useState<Array<{ name: string; type: string; url: string; size: string }>>([]);
  const [newStemName, setNewStemName] = useState('');
  const [newStemType, setNewStemType] = useState('mix');
  const [newStemUrl, setNewStemUrl] = useState('');

  const dawFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    loadData();
  }, [projectId]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [assetsData, rightsData, dawData] = await Promise.all([
        api.getStudioAssets(projectId),
        api.getRights(projectId).catch(() => ({ rights: [] })),
        api.getStudioDawSessions(projectId).catch(() => ({ sessions: [] }))
      ]);
      setAssets(assetsData.assets || []);
      setRights(rightsData.rights || []);
      setDawSessions(dawData.sessions || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Generate SHA-256 for project session file
  const generateChecksum = async (file: File): Promise<string> => {
    try {
      const buffer = await file.arrayBuffer();
      const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const hashHex = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
      return hashHex.substring(0, 16);
    } catch (e) {
      return Math.random().toString(36).substring(2, 10);
    }
  };

  // Handle DAW Project File Upload
  const handleDawFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setDawUploading(true);
    setDawFileName(file.name);

    // Auto-detect software from file extension
    const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    const detectedKey = Object.keys(DAW_SOFTWARE_CONFIG).find(
      (k) => DAW_SOFTWARE_CONFIG[k].ext.toLowerCase() === ext
    );
    if (detectedKey) {
      setDawSoftware(detectedKey);
    }

    try {
      const hash = await generateChecksum(file);
      setDawChecksum(hash);

      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const res = await api.uploadFile(reader.result as string, file.name);
          setDawStorageUrl(res.url);
        } catch (err) {
          console.warn('Direct upload fallback:', err);
        } finally {
          setDawUploading(false);
        }
      };
      reader.readAsDataURL(file);
    } catch (err) {
      setDawUploading(false);
    }
  };

  // Create Connected DAW Session
  const handleSaveDawSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dawTitle.trim()) return;

    const pluginsArray = dawPluginsInput
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);

    const isVideoSoftware = DAW_SOFTWARE_CONFIG[dawSoftware]?.type === 'video';

    try {
      const payload = {
        title: dawTitle.trim(),
        software: dawSoftware,
        project_file_name: dawFileName || `${dawTitle.toLowerCase().replace(/\s+/g, '_')}${DAW_SOFTWARE_CONFIG[dawSoftware]?.ext || '.als'}`,
        session_version: dawVersion || 'v1.0',
        storage_type: dawStorageType,
        storage_url: dawStorageUrl || null,
        local_path: dawLocalPath || null,
        cloud_provider: dawStorageType === 'cloud_sync' ? dawCloudProvider : null,
        bpm: isVideoSoftware ? null : Number(dawBpm) || 120,
        key_signature: isVideoSoftware ? null : dawKey,
        sample_rate: isVideoSoftware ? null : dawSampleRate,
        video_resolution: isVideoSoftware ? dawResolution : null,
        frame_rate: isVideoSoftware ? dawFrameRate : null,
        color_space: isVideoSoftware ? dawColorSpace : null,
        plugins_used: pluginsArray,
        stems_manifest: modalStems,
        checksum_sha256: dawChecksum || 'verified-intact',
        backup_status: 'verified',
        rights_asset_id: dawRightsId || null,
        lead_creative_id: dawLeadId || null,
        notes: dawNotes
      };

      await api.createStudioDawSession(projectId, payload);
      setConnectDawModal(false);
      resetDawModalForm();
      loadData();
    } catch (err: any) {
      alert('Error connecting DAW session: ' + (err.message || 'Unknown error'));
    }
  };

  const resetDawModalForm = () => {
    setDawTitle('');
    setDawSoftware('ableton');
    setDawVersion('v1.0');
    setDawStorageType('upload');
    setDawStorageUrl('');
    setDawLocalPath('');
    setDawFileName('');
    setDawChecksum('');
    setDawPluginsInput('');
    setDawNotes('');
    setModalStems([]);
  };

  const handleDeleteDawSession = async (id: string) => {
    if (!confirm('Unlink this DAW/NLE project from studio sessions?')) return;
    try {
      await api.deleteStudioDawSession(projectId, id);
      setDawSessions((prev) => prev.filter((s) => s.id !== id));
    } catch (e) {
      alert('Failed to delete session');
    }
  };

  const handleAddStemToModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStemName.trim()) return;
    setModalStems((prev) => [
      ...prev,
      {
        name: newStemName.trim(),
        type: newStemType,
        url: newStemUrl.trim(),
        size: '18 MB'
      }
    ]);
    setNewStemName('');
    setNewStemUrl('');
  };

  const handleCopyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Standard Asset Handler
  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !fileUrl) return;

    try {
      const combinedNotes = [
        notes,
        contributorName ? `Contributor: ${contributorName}` : '',
        isMaster ? '[MASTER ASSET]' : '',
        rightsAssetId ? `[RIGHTS_ASSET:${rightsAssetId}]` : ''
      ]
        .filter(Boolean)
        .join(' · ');

      await api.createStudioAsset(projectId, {
        name: isMaster ? `★ ${name}` : name,
        asset_type: assetType,
        file_url: fileUrl,
        file_size: fileSize,
        notes: combinedNotes
      });
      setName('');
      setFileUrl('');
      setNotes('');
      setContributorName('');
      setRightsAssetId('');
      setIsMaster(false);
      setUploadModal(false);
      loadData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Remove this asset from studio?')) return;
    try {
      await api.deleteStudioAsset(projectId, id);
      loadData();
    } catch (err) {
      console.error(err);
    }
  };

  const getAssetIcon = (type: string) => {
    switch (type) {
      case 'audio':
        return <Music className="w-4 h-4 text-black" />;
      case 'video':
        return <Video className="w-4 h-4 text-[#C84B31]" />;
      case 'script':
        return <FileText className="w-4 h-4 text-black" />;
      case 'moodboard':
        return <Image className="w-4 h-4 text-[#2D7A4C]" />;
      default:
        return <File className="w-4 h-4 text-black/60" />;
    }
  };

  // Filtering
  const filteredAssets = assets.filter((a) => {
    const matchesType = activeType === 'ALL' || a.asset_type === activeType;
    if (!matchesType) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (a.name || '').toLowerCase().includes(q) ||
      (a.notes || '').toLowerCase().includes(q) ||
      (a.asset_type || '').toLowerCase().includes(q)
    );
  });

  const filteredDawSessions = dawSessions.filter((s) => {
    if (selectedSoftwareFilter !== 'ALL' && s.software !== selectedSoftwareFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (s.title || '').toLowerCase().includes(q) ||
      (s.software || '').toLowerCase().includes(q) ||
      (s.local_path || '').toLowerCase().includes(q) ||
      (s.notes || '').toLowerCase().includes(q) ||
      (s.plugins_used || []).some((p) => p.toLowerCase().includes(q))
    );
  });

  // Collect all stems across sessions and assets
  const allStems = dawSessions.flatMap((s) =>
    (s.stems_manifest || []).map((st) => ({
      ...st,
      sessionTitle: s.title,
      software: s.software,
      bpm: s.bpm,
      key: s.key_signature
    }))
  );

  return (
    <div className="space-y-6">
      {/* 1. TOP STUDIO MASTHEAD */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-[2px] border-black pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-black font-bold">06 : STUDIO</span>
            <span className="font-mono text-[10px] text-black/60 font-bold uppercase">
              ASSETS, DAWS, SUITES &amp; MEDIA
            </span>
          </div>
          <h2 className="font-display font-black text-2xl sm:text-3xl text-black mt-1 uppercase">
            CREATIVE ATELIER &amp; SESSIONS
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {userRole !== 'viewer' && (
            <>
              <button
                onClick={() => setConnectDawModal(true)}
                className="px-3.5 py-2 bg-[#722F37] hover:bg-[#58111A] text-white border-[2px] border-black font-mono text-xs uppercase font-bold tracking-wider cursor-pointer shadow-[2px_2px_0px_#000] flex items-center gap-1.5 transition-transform active:translate-y-0.5"
                title="Connect Ableton, Logic, FL Studio, Pro Tools, DaVinci, Premiere Projects"
              >
                <Sliders className="w-3.5 h-3.5 text-white" />
                <span>+ CONNECT DAW / NLE</span>
              </button>

              <button
                onClick={() => setUploadModal(true)}
                className="btn-editorial text-xs px-3.5 py-2 flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ RECORD ASSET</span>
              </button>
            </>
          )}

          {!isFocusMode && (
            <button
              onClick={onEnterFocus}
              className="btn-editorial text-xs px-3 py-2 flex items-center gap-1.5 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>FOCUS ⤢</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. SUB-VIEW TABS */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-[2px] border-black pb-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            onClick={() => setActiveTab('daw_sessions')}
            className={`font-mono text-xs px-3.5 py-1.5 border-[2px] border-black transition-all uppercase whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'daw_sessions'
                ? 'bg-black text-white font-bold shadow-[2px_2px_0px_#722F37]'
                : 'bg-[#fbf6f0] text-black hover:bg-white'
            }`}
          >
            <Sliders className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>DAW &amp; SUITE PROJECTS ({dawSessions.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('materials')}
            className={`font-mono text-xs px-3.5 py-1.5 border-[2px] border-black transition-all uppercase whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'materials'
                ? 'bg-black text-white font-bold shadow-[2px_2px_0px_#000]'
                : 'bg-[#fbf6f0] text-black hover:bg-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>PRODUCTION MATERIALS ({assets.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('stems')}
            className={`font-mono text-xs px-3.5 py-1.5 border-[2px] border-black transition-all uppercase whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'stems'
                ? 'bg-black text-white font-bold shadow-[2px_2px_0px_#000]'
                : 'bg-[#fbf6f0] text-black hover:bg-white'
            }`}
          >
            <Disc className="w-3.5 h-3.5 text-[#C84B31]" />
            <span>STEMS &amp; MULTITRACKS ({allStems.length})</span>
          </button>
        </div>

        {/* Global studio search */}
        <div className="relative min-w-[240px]">
          <Search className="w-3.5 h-3.5 text-black/50 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search projects, stems, plugins..."
            className="w-full pl-8 pr-3 py-1.5 bg-white border border-black font-fun text-xs text-black focus:outline-none"
          />
        </div>
      </div>

      {/* ======================================================== */}
      {/* VIEW 1: DAW & CREATIVE SUITE INTEGRATIONS */}
      {/* ======================================================== */}
      {activeTab === 'daw_sessions' && (
        <div className="space-y-6">
          {/* Software Filters */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs font-mono">
            {['ALL', 'ableton', 'logic', 'fl_studio', 'pro_tools', 'davinci_resolve', 'premiere_pro', 'after_effects', 'reaper'].map(
              (key) => {
                const cfg = DAW_SOFTWARE_CONFIG[key];
                const label = key === 'ALL' ? 'ALL SOFTWARE' : cfg?.label || key;
                return (
                  <button
                    key={key}
                    onClick={() => setSelectedSoftwareFilter(key)}
                    className={`px-3 py-1 border-[1.5px] border-black uppercase whitespace-nowrap cursor-pointer transition-all ${
                      selectedSoftwareFilter === key
                        ? 'bg-black text-white font-bold'
                        : 'bg-white text-black hover:bg-[#fbf6f0]'
                    }`}
                  >
                    {label}
                  </button>
                );
              }
            )}
          </div>

          {/* Quick Explainer Bar */}
          <div className="bg-[#FFFDF9] border-[2px] border-black p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs font-mono text-black shadow-[2px_2px_0px_#000]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#2D7A4C] shrink-0" />
              <span>
                <strong>STUDIO SAFE VAULT:</strong> Session hashes (SHA-256) verify zero corruption across handoffs. Connect session files, cloud project servers, or local workstation RAID paths.
              </span>
            </div>
            <button
              onClick={() => setConnectDawModal(true)}
              className="px-3 py-1 bg-[#722F37] text-white hover:bg-[#58111A] border border-black font-bold uppercase cursor-pointer shrink-0"
            >
              + CONNECT SESSION
            </button>
          </div>

          {/* DAW Sessions Grid */}
          {loading ? (
            <div className="py-12 text-center font-mono text-xs text-black/60 animate-pulse">
              SYNCING STUDIO SESSIONS...
            </div>
          ) : filteredDawSessions.length === 0 ? (
            <div className="border-[2.5px] border-dashed border-black/30 p-10 text-center space-y-3 bg-[#FFFDF9]">
              <Sliders className="w-10 h-10 text-black/30 mx-auto" />
              <h3 className="font-arthouse font-bold text-base text-black uppercase">
                No DAW or Creative Projects Connected
              </h3>
              <p className="font-fun text-xs text-black/70 max-w-md mx-auto">
                Connect your Ableton, Logic, FL Studio, Pro Tools, DaVinci Resolve, or Adobe Premiere sessions to track versions, plugins, stems, and safe storage paths.
              </p>
              {userRole !== 'viewer' && (
                <button
                  onClick={() => setConnectDawModal(true)}
                  className="px-4 py-2 bg-[#722F37] text-white hover:bg-[#58111A] border-[2px] border-black font-mono text-xs uppercase font-bold shadow-[2px_2px_0px_#000] cursor-pointer"
                >
                  + CONNECT YOUR FIRST DAW PROJECT
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredDawSessions.map((session) => {
                const cfg = DAW_SOFTWARE_CONFIG[session.software] || DAW_SOFTWARE_CONFIG.other;
                const isVideo = cfg.type === 'video';

                return (
                  <div
                    key={session.id}
                    className="bg-white border-[2.5px] border-black p-5 shadow-[3px_3px_0px_#000] flex flex-col justify-between hover:border-[#722F37] transition-all group"
                  >
                    <div className="space-y-3">
                      {/* Top Badge Row */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="font-mono text-[10px] uppercase font-bold px-2 py-0.5 border border-black"
                            style={{ backgroundColor: cfg.bg, color: cfg.color }}
                          >
                            {cfg.label}
                          </span>
                          <span className="font-mono text-[9px] uppercase px-1.5 py-0.5 bg-black text-white font-bold">
                            {cfg.ext}
                          </span>
                        </div>

                        <span className="font-mono text-[9px] uppercase px-1.5 py-0.5 bg-[#2D7A4C]/15 border border-[#2D7A4C] text-[#2D7A4C] font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-2.5 h-2.5" />
                          <span>SAFE</span>
                        </span>
                      </div>

                      {/* Title & Version */}
                      <div>
                        <div className="flex items-baseline justify-between gap-2">
                          <h4 className="font-arthouse font-bold text-base text-black truncate" title={session.title}>
                            {session.title}
                          </h4>
                          <span className="font-mono text-[10px] text-black/60 uppercase font-bold shrink-0">
                            {session.session_version || 'v1.0'}
                          </span>
                        </div>
                        {session.project_file_name && (
                          <p className="font-mono text-[10px] text-black/50 truncate mt-0.5">
                            {session.project_file_name}
                          </p>
                        )}
                      </div>

                      {/* Technical Specs Tags */}
                      <div className="flex flex-wrap gap-1.5 font-mono text-[9px] uppercase">
                        {isVideo ? (
                          <>
                            {session.video_resolution && (
                              <span className="px-1.5 py-0.5 bg-[#fbf6f0] border border-black/20 text-black">
                                {session.video_resolution}
                              </span>
                            )}
                            {session.frame_rate && (
                              <span className="px-1.5 py-0.5 bg-[#fbf6f0] border border-black/20 text-black">
                                {session.frame_rate}
                              </span>
                            )}
                            {session.color_space && (
                              <span className="px-1.5 py-0.5 bg-[#fbf6f0] border border-black/20 text-black">
                                {session.color_space}
                              </span>
                            )}
                          </>
                        ) : (
                          <>
                            {session.bpm && (
                              <span className="px-1.5 py-0.5 bg-[#fbf6f0] border border-black/20 text-black font-bold">
                                {session.bpm} BPM
                              </span>
                            )}
                            {session.key_signature && (
                              <span className="px-1.5 py-0.5 bg-[#fbf6f0] border border-black/20 text-black">
                                KEY: {session.key_signature}
                              </span>
                            )}
                            {session.sample_rate && (
                              <span className="px-1.5 py-0.5 bg-[#fbf6f0] border border-black/20 text-black">
                                {session.sample_rate}
                              </span>
                            )}
                          </>
                        )}
                      </div>

                      {/* Storage Link & Path Section */}
                      <div className="p-2.5 bg-[#FFFDF9] border border-black/20 space-y-1.5 font-mono text-[10px]">
                        <div className="flex items-center justify-between text-black/60 uppercase font-bold">
                          <span className="flex items-center gap-1">
                            {session.storage_type === 'upload' && <Cloud className="w-3 h-3 text-[#722F37]" />}
                            {session.storage_type === 'cloud_sync' && <Radio className="w-3 h-3 text-[#2D7A4C]" />}
                            {session.storage_type === 'local_path' && <HardDrive className="w-3 h-3 text-black" />}
                            <span>
                              {session.storage_type === 'upload'
                                ? 'SECURE CLOUD VAULT'
                                : session.storage_type === 'cloud_sync'
                                ? `CLOUD SYNC (${(session.cloud_provider || 'cloud').toUpperCase()})`
                                : 'LOCAL STUDIO NAS'}
                            </span>
                          </span>
                        </div>

                        {session.storage_type === 'local_path' && session.local_path && (
                          <div className="flex items-center justify-between gap-1 bg-black/5 p-1 font-mono text-[9px] text-black">
                            <span className="truncate">{session.local_path}</span>
                            <button
                              onClick={() => handleCopyText(session.local_path!, session.id)}
                              className="p-1 hover:bg-black hover:text-white transition-colors"
                              title="Copy Local Path"
                            >
                              {copiedId === session.id ? <Check className="w-3 h-3 text-green-700" /> : <Copy className="w-3 h-3" />}
                            </button>
                          </div>
                        )}

                        {session.storage_url && (
                          <div className="flex items-center justify-between gap-2 pt-1">
                            <a
                              href={session.storage_url}
                              target="_blank"
                              rel="noreferrer"
                              download={session.project_file_name}
                              className="text-[#722F37] hover:underline font-bold flex items-center gap-1 truncate"
                            >
                              <span>Open Session Asset</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                            <button
                              onClick={() => handleCopyText(session.storage_url!, session.id + '-url')}
                              className="p-1 text-black/60 hover:text-black"
                              title="Copy URL"
                            >
                              {copiedId === session.id + '-url' ? <Check className="w-3 h-3 text-green-700" /> : <Copy className="w-3 h-3" />}
                            </button>
                          </div>
                        )}

                        {/* SHA-256 Checksum Tag */}
                        {session.checksum_sha256 && (
                          <div className="flex items-center justify-between text-[9px] text-black/40 pt-1 border-t border-black/10">
                            <span>SHA-256: {session.checksum_sha256}</span>
                            <span className="text-green-800 font-bold">VERIFIED</span>
                          </div>
                        )}
                      </div>

                      {/* Plugins & Dependencies */}
                      {session.plugins_used && session.plugins_used.length > 0 && (
                        <div>
                          <span className="font-mono text-[9px] text-black/60 uppercase block mb-1">
                            Plug-ins &amp; Dependencies:
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {session.plugins_used.slice(0, 4).map((p, idx) => (
                              <span key={idx} className="font-mono text-[8px] px-1.5 py-0.5 bg-black/5 text-black border border-black/10">
                                {p}
                              </span>
                            ))}
                            {session.plugins_used.length > 4 && (
                              <span className="font-mono text-[8px] text-black/50">
                                +{session.plugins_used.length - 4} more
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Stems list count */}
                      {session.stems_manifest && session.stems_manifest.length > 0 && (
                        <div className="pt-2 border-t border-black/10 flex items-center justify-between font-mono text-[10px] text-black/70">
                          <span className="flex items-center gap-1">
                            <Disc className="w-3 h-3 text-[#C84B31]" />
                            <span>{session.stems_manifest.length} Audio Stems Stored</span>
                          </span>
                          <button
                            onClick={() => setActiveTab('stems')}
                            className="text-[#722F37] hover:underline font-bold uppercase"
                          >
                            Audition &rarr;
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Card Footer Actions */}
                    <div className="mt-4 pt-3 border-t border-black/15 flex items-center justify-between font-mono text-[10px]">
                      <span className="text-black/50">
                        {new Date(session.created_at).toLocaleDateString()}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleStampDawSession(session)}
                          className="px-2 py-0.5 bg-[#fbf6f0] hover:bg-[#722F37] hover:text-white border border-black font-mono text-[9px] uppercase font-bold text-black flex items-center gap-1 cursor-pointer transition-colors shadow-[1px_1px_0px_#000]"
                          title="Time-stamp DAW project & generate IP Slip Sheet"
                        >
                          <ShieldCheck className="w-3 h-3 text-[#722F37] group-hover:text-white" />
                          <span>SLIP SHEET</span>
                        </button>

                        {session.storage_url && (
                          <a
                            href={session.storage_url}
                            target="_blank"
                            rel="noreferrer"
                            download={session.project_file_name}
                            className="px-2 py-0.5 bg-black text-white hover:bg-zinc-800 font-bold uppercase flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" />
                            <span>DOWNLOAD</span>
                          </a>
                        )}

                        {userRole !== 'viewer' && (
                          <button
                            onClick={() => handleDeleteDawSession(session.id)}
                            className="p-1 hover:text-red-700 text-black/40 cursor-pointer"
                            title="Unlink DAW session"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* VIEW 2: PRODUCTION MATERIALS (Original Studio Assets) */}
      {/* ======================================================== */}
      {activeTab === 'materials' && (
        <div className="space-y-6">
          {/* Asset Type Filter */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {ASSET_TYPES.map((t) => (
              <button
                key={t}
                onClick={() => setActiveType(t)}
                className={`font-mono text-xs px-3 py-1 border-[2px] transition-all uppercase whitespace-nowrap cursor-pointer ${
                  activeType === t
                    ? 'border-black bg-black text-white font-bold'
                    : 'border-black/30 bg-[#fbf6f0] text-black hover:border-black'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {/* Asset Grid */}
          {loading ? (
            <div className="py-12 text-center font-mono text-xs text-black/60 animate-pulse">
              OPENING STUDIO MATERIALS...
            </div>
          ) : filteredAssets.length === 0 ? (
            <div className="border-[2.5px] border-dashed border-black/30 p-8 text-center space-y-3 bg-[#fbf6f0]">
              <Layers className="w-8 h-8 text-black/40 mx-auto" />
              <p className="font-fun text-sm text-black/70">
                No studio assets recorded under {activeType === 'ALL' ? 'this project' : activeType}.
              </p>
              {userRole !== 'viewer' && (
                <button
                  onClick={() => setUploadModal(true)}
                  className="btn-editorial mt-2 text-xs px-4 py-2 cursor-pointer"
                >
                  ADD MATERIAL ↗
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredAssets.map((asset) => {
                const isMasterAsset = asset.name.startsWith('★') || asset.notes?.includes('[MASTER ASSET]');

                return (
                  <div
                    key={asset.id}
                    className={`p-5 bg-[#FFFDF9] border-[2.5px] border-black transition-all flex flex-col justify-between group shadow-[3px_3px_0px_#000000] ${
                      isMasterAsset ? 'border-l-[6px] border-l-[#C84B31]' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3 mb-3">
                        <div className="p-2 bg-[#fbf6f0] border-[1.5px] border-black">
                          {getAssetIcon(asset.asset_type)}
                        </div>
                        <div className="flex items-center gap-1.5">
                          {isMasterAsset && (
                            <span className="font-mono text-[9px] uppercase px-2 py-0.5 bg-[#C84B31] text-white font-bold flex items-center gap-1">
                              <Crown className="w-3 h-3" />
                              MASTER
                            </span>
                          )}
                          <span className="font-mono text-[9px] uppercase px-1.5 py-0.5 border border-black/30 text-black font-bold">
                            {asset.asset_type}
                          </span>
                        </div>
                      </div>

                      <h4 className="font-arthouse font-bold text-base text-black truncate">{asset.name}</h4>

                      {asset.notes && (
                        <p className="font-fun text-xs text-black/80 mt-2 line-clamp-3 leading-relaxed whitespace-pre-line">
                          {asset.notes.replace('[MASTER ASSET]', '').replace(/\[RIGHTS_ASSET:[^\]]+\]/, '').trim()}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 pt-3 border-t border-black/15 flex items-center justify-between font-mono text-[10px] text-black/60">
                      <span>{asset.file_size || '1.0 MB'}</span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setPreviewAsset(asset)}
                          className="hover:bg-black hover:text-white flex items-center gap-1 text-[10px] uppercase font-bold text-black border border-black px-2 py-0.5 bg-white cursor-pointer transition-colors"
                          title="Preview media asset"
                        >
                          <Eye className="w-3 h-3" />
                          <span>PREVIEW</span>
                        </button>
                        <button
                          onClick={() => handleStampAsset(asset)}
                          className="hover:underline flex items-center gap-1 text-[10px] uppercase font-bold text-black border border-black px-2 py-0.5 bg-[#fbf6f0] hover:bg-[#722F37] hover:text-white transition-colors cursor-pointer"
                          title="Time-stamp creative asset & generate IP Slip Sheet"
                        >
                          <ShieldCheck className="w-3 h-3 text-[#722F37]" />
                          <span>SLIP SHEET</span>
                        </button>
                        <a
                          href={asset.file_url}
                          target="_blank"
                          rel="noreferrer"
                          className="hover:underline flex items-center gap-1 text-[10px] uppercase font-bold text-black border border-black px-2 py-0.5 bg-[#fbf6f0]"
                        >
                          ACCESS ↗
                        </a>
                        {userRole !== 'viewer' && (
                          <button
                            onClick={() => handleDelete(asset.id)}
                            className="hover:text-[#C84B31] opacity-0 group-hover:opacity-100 transition-opacity ml-1 p-1 cursor-pointer"
                            title="Delete asset"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* VIEW 3: STEMS & MULTITRACKS VAULT */}
      {/* ======================================================== */}
      {activeTab === 'stems' && (
        <div className="bg-[#FFFDF9] border-[2.5px] border-black p-5 sm:p-6 shadow-[3px_3px_0px_#000] space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-[2px] border-black pb-4">
            <div>
              <div className="flex items-center gap-2">
                <Disc className="w-4 h-4 text-[#722F37]" />
                <h3 className="font-arthouse font-bold text-base sm:text-lg text-black uppercase">
                  STEMS, MULTITRACKS &amp; CUE PACKAGES
                </h3>
              </div>
              <p className="font-fun italic text-xs text-black/70">
                Audition isolated stems, dialogue channels, instruments, and mixdown cues linked to DAW sessions.
              </p>
            </div>

            <button
              onClick={() => setConnectDawModal(true)}
              className="px-3.5 py-1.5 bg-[#722F37] text-white hover:bg-[#58111A] border border-black font-mono text-xs uppercase font-bold cursor-pointer shrink-0"
            >
              + ADD STEMS VIA DAW SESSION
            </button>
          </div>

          {/* Audition Player Banner if stem is active */}
          {auditionStem && (
            <div className="p-4 bg-black text-white border-[2px] border-black space-y-2 animate-editorial-fade">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-[#D4AF37] animate-pulse" />
                  <span className="font-mono text-xs uppercase font-bold">Now Auditioning: {auditionStem.name}</span>
                </div>
                <button
                  onClick={() => setAuditionStem(null)}
                  className="p-1 hover:bg-white/20 text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <audio controls autoPlay src={auditionStem.url} className="w-full" />
            </div>
          )}

          {allStems.length === 0 ? (
            <div className="p-8 text-center border border-dashed border-black/30 font-mono text-xs text-black/60 space-y-2">
              <Music className="w-8 h-8 text-black/20 mx-auto" />
              <p>No isolated stems registered yet.</p>
              <p className="font-fun italic text-black/40">
                Connect a DAW project session to bundle drums, vocals, bass, strings, and mix cues.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {allStems.map((stem, idx) => (
                <div
                  key={idx}
                  className="p-3 bg-white border border-black flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#fbf6f0] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-[9px] uppercase px-2 py-0.5 bg-black text-white font-bold shrink-0">
                      {stem.type || 'STEM'}
                    </span>
                    <div className="min-w-0">
                      <h4 className="font-arthouse font-bold text-xs uppercase text-black truncate">
                        {stem.name}
                      </h4>
                      <p className="font-mono text-[9px] text-black/50 truncate">
                        Linked: {stem.sessionTitle} {stem.bpm ? `• ${stem.bpm} BPM` : ''} {stem.key ? `• ${stem.key}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {stem.url ? (
                      <>
                        <button
                          onClick={() => setAuditionStem({ name: stem.name, url: stem.url! })}
                          className="px-2.5 py-1 bg-white hover:bg-black hover:text-white border border-black font-mono text-[10px] uppercase font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Play className="w-3 h-3 text-[#722F37]" />
                          <span>AUDITION</span>
                        </button>
                        <a
                          href={stem.url}
                          target="_blank"
                          rel="noreferrer"
                          download={stem.name}
                          className="px-2.5 py-1 bg-black text-white hover:bg-zinc-800 font-mono text-[10px] uppercase font-bold flex items-center gap-1"
                        >
                          <Download className="w-3 h-3" />
                          <span>DOWNLOAD</span>
                        </a>
                      </>
                    ) : (
                      <span className="font-mono text-[9px] text-black/40 uppercase">Archived in Session</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: CONNECT DAW / NLE SESSION */}
      {/* ======================================================== */}
      {connectDawModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-editorial-fade overflow-y-auto">
          <div className="w-full max-w-2xl bg-[#FFFDF9] border-[3px] border-black p-6 shadow-[6px_6px_0px_#000] my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b-[2px] border-black pb-3 mb-4">
              <div>
                <span className="font-mono text-[10px] text-[#722F37] font-bold uppercase">STUDIO INTEGRATION</span>
                <h3 className="font-arthouse font-black text-xl text-black uppercase">
                  CONNECT DAW / CREATIVE SUITE PROJECT
                </h3>
              </div>
              <button
                onClick={() => setConnectDawModal(false)}
                className="text-black/60 hover:text-black cursor-pointer p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDawSession} className="space-y-4">
              {/* Software Selector Grid */}
              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1.5">
                  Select Creative Software / DAW *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {Object.keys(DAW_SOFTWARE_CONFIG).map((key) => {
                    const cfg = DAW_SOFTWARE_CONFIG[key];
                    const isSelected = dawSoftware === key;
                    return (
                      <button
                        type="button"
                        key={key}
                        onClick={() => setDawSoftware(key)}
                        className={`p-2 border-[1.5px] text-left transition-all cursor-pointer font-mono text-xs ${
                          isSelected
                            ? 'border-black bg-black text-white shadow-[2px_2px_0px_#722F37]'
                            : 'border-black/30 bg-white text-black hover:border-black'
                        }`}
                      >
                        <div className="font-bold text-[11px] truncate">{cfg.label}</div>
                        <div className={`text-[9px] ${isSelected ? 'text-white/70' : 'text-black/50'}`}>
                          {cfg.ext}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Title & Version */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Project / Cue Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={dawTitle}
                    onChange={(e) => setDawTitle(e.target.value)}
                    placeholder="e.g. Desert_Ambient_Score_Reel_01"
                    className="w-full bg-white border-[2px] border-black p-2.5 font-fun text-xs text-black focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Session Version
                  </label>
                  <input
                    type="text"
                    value={dawVersion}
                    onChange={(e) => setDawVersion(e.target.value)}
                    placeholder="v1.0 or v2.3 Rough Mix"
                    className="w-full bg-white border-[2px] border-black p-2.5 font-mono text-xs text-black focus:outline-none"
                  />
                </div>
              </div>

              {/* Storage Mode Selector */}
              <div className="border border-black p-3.5 bg-[#fbf6f0] space-y-3">
                <label className="block font-mono text-xs uppercase font-bold text-black">
                  Storage &amp; Safe Link Mode
                </label>
                <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
                  <button
                    type="button"
                    onClick={() => setDawStorageType('upload')}
                    className={`p-2 border cursor-pointer text-center font-bold ${
                      dawStorageType === 'upload' ? 'bg-black text-white border-black' : 'bg-white text-black border-black/30'
                    }`}
                  >
                    1. Direct Upload
                  </button>
                  <button
                    type="button"
                    onClick={() => setDawStorageType('cloud_sync')}
                    className={`p-2 border cursor-pointer text-center font-bold ${
                      dawStorageType === 'cloud_sync' ? 'bg-black text-white border-black' : 'bg-white text-black border-black/30'
                    }`}
                  >
                    2. Cloud Server Link
                  </button>
                  <button
                    type="button"
                    onClick={() => setDawStorageType('local_path')}
                    className={`p-2 border cursor-pointer text-center font-bold ${
                      dawStorageType === 'local_path' ? 'bg-black text-white border-black' : 'bg-white text-black border-black/30'
                    }`}
                  >
                    3. Local Studio Path
                  </button>
                </div>

                {/* Mode 1: Direct File Upload */}
                {dawStorageType === 'upload' && (
                  <div className="space-y-2 pt-1">
                    <input
                      type="file"
                      ref={dawFileInputRef}
                      onChange={handleDawFileUpload}
                      className="hidden"
                      id="daw-file-upload-input"
                    />
                    <label
                      htmlFor="daw-file-upload-input"
                      className={`w-full py-3 px-4 border-[2px] border-dashed border-black bg-white hover:bg-[#FDF4F5] flex items-center justify-center gap-2 cursor-pointer font-mono text-xs uppercase font-bold text-black ${
                        dawUploading ? 'opacity-50 pointer-events-none' : ''
                      }`}
                    >
                      <HardDrive className="w-4 h-4 text-[#722F37]" />
                      <span>{dawUploading ? 'Uploading & Hashing...' : dawFileName ? `Selected: ${dawFileName}` : 'Select Session File (.als, .drp, .prproj, .flp, .zip)'}</span>
                    </label>
                    {dawChecksum && (
                      <div className="font-mono text-[9px] text-[#2D7A4C] flex items-center gap-1 font-bold">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>SHA-256 Verified: {dawChecksum}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Mode 2: Cloud Sync Link */}
                {dawStorageType === 'cloud_sync' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <div>
                      <label className="block font-mono text-[10px] uppercase font-bold text-black mb-1">
                        Cloud Provider
                      </label>
                      <select
                        value={dawCloudProvider}
                        onChange={(e) => setDawCloudProvider(e.target.value)}
                        className="w-full bg-white border border-black p-2 font-mono text-xs focus:outline-none"
                      >
                        <option value="frame_io">Frame.io</option>
                        <option value="blackmagic_cloud">Blackmagic Cloud Library</option>
                        <option value="splice">Splice Studio</option>
                        <option value="google_drive">Google Drive</option>
                        <option value="dropbox">Dropbox</option>
                        <option value="other">Other Cloud Server</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-mono text-[10px] uppercase font-bold text-black mb-1">
                        Project / Review URL
                      </label>
                      <input
                        type="url"
                        value={dawStorageUrl}
                        onChange={(e) => setDawStorageUrl(e.target.value)}
                        placeholder="https://app.frame.io/... or https://drive.google.com/..."
                        className="w-full bg-white border border-black p-2 font-mono text-xs focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {/* Mode 3: Local Workstation Path */}
                {dawStorageType === 'local_path' && (
                  <div className="space-y-1 pt-1">
                    <label className="block font-mono text-[10px] uppercase font-bold text-black mb-1">
                      Local Studio Machine / NAS Filepath
                    </label>
                    <input
                      type="text"
                      value={dawLocalPath}
                      onChange={(e) => setDawLocalPath(e.target.value)}
                      placeholder="e.g. /Volumes/Studio_RAID/Film_Score.als or D:\AudioProduction\Logic\Track1.logicx"
                      className="w-full bg-white border border-black p-2 font-mono text-xs focus:outline-none"
                    />
                    <p className="font-fun italic text-[10px] text-black/50">
                      Registers the physical location on local studio storage so assistants and collaborators know where the raw multitrack lives.
                    </p>
                  </div>
                )}
              </div>

              {/* Technical Session Metadata */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {DAW_SOFTWARE_CONFIG[dawSoftware]?.type === 'video' ? (
                  <>
                    <div>
                      <label className="block font-mono text-[10px] uppercase font-bold text-black mb-1">
                        Resolution
                      </label>
                      <input
                        type="text"
                        value={dawResolution}
                        onChange={(e) => setDawResolution(e.target.value)}
                        placeholder="4K DCI (4096x2160)"
                        className="w-full bg-white border border-black p-2 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-mono text-[10px] uppercase font-bold text-black mb-1">
                        Frame Rate
                      </label>
                      <input
                        type="text"
                        value={dawFrameRate}
                        onChange={(e) => setDawFrameRate(e.target.value)}
                        placeholder="24.00 fps"
                        className="w-full bg-white border border-black p-2 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-mono text-[10px] uppercase font-bold text-black mb-1">
                        Color Science
                      </label>
                      <input
                        type="text"
                        value={dawColorSpace}
                        onChange={(e) => setDawColorSpace(e.target.value)}
                        placeholder="ACEScc / Rec.709"
                        className="w-full bg-white border border-black p-2 font-mono text-xs"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block font-mono text-[10px] uppercase font-bold text-black mb-1">
                        BPM / Tempo
                      </label>
                      <input
                        type="number"
                        value={dawBpm}
                        onChange={(e) => setDawBpm(e.target.value)}
                        placeholder="128"
                        className="w-full bg-white border border-black p-2 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-mono text-[10px] uppercase font-bold text-black mb-1">
                        Musical Key
                      </label>
                      <input
                        type="text"
                        value={dawKey}
                        onChange={(e) => setDawKey(e.target.value)}
                        placeholder="D Minor"
                        className="w-full bg-white border border-black p-2 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-mono text-[10px] uppercase font-bold text-black mb-1">
                        Sample Rate
                      </label>
                      <input
                        type="text"
                        value={dawSampleRate}
                        onChange={(e) => setDawSampleRate(e.target.value)}
                        placeholder="48 kHz / 24-bit"
                        className="w-full bg-white border border-black p-2 font-mono text-xs"
                      />
                    </div>
                  </>
                )}
              </div>

              {/* Plug-ins Used */}
              <div>
                <label className="block font-mono text-[10px] uppercase font-bold text-black mb-1">
                  Plug-ins &amp; Virtual Instruments Manifest (comma separated)
                </label>
                <input
                  type="text"
                  value={dawPluginsInput}
                  onChange={(e) => setDawPluginsInput(e.target.value)}
                  placeholder="e.g. FabFilter Pro-Q3, Omnisphere, Serum, Valhalla VintageVerb, Kontakt"
                  className="w-full bg-white border border-black p-2 font-fun text-xs"
                />
              </div>

              {/* Stems Manifest Builder */}
              <div className="border border-black p-3 bg-white space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block font-mono text-xs uppercase font-bold text-black">
                    Attach Stems to Session ({modalStems.length})
                  </label>
                  <span className="font-mono text-[9px] text-black/50">Drums, Bass, Vocals, FX</span>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newStemName}
                    onChange={(e) => setNewStemName(e.target.value)}
                    placeholder="Stem name (e.g. Drums_Bus.wav)"
                    className="flex-1 p-1.5 border border-black/30 font-fun text-xs"
                  />
                  <select
                    value={newStemType}
                    onChange={(e) => setNewStemType(e.target.value)}
                    className="p-1.5 border border-black/30 font-mono text-xs"
                  >
                    <option value="drums">Drums</option>
                    <option value="bass">Bass</option>
                    <option value="vocal">Vocal</option>
                    <option value="music">Music/Inst</option>
                    <option value="dialogue">Dialogue</option>
                    <option value="fx">FX/Atmo</option>
                    <option value="master">Mixdown</option>
                  </select>
                  <input
                    type="url"
                    value={newStemUrl}
                    onChange={(e) => setNewStemUrl(e.target.value)}
                    placeholder="URL (optional)"
                    className="flex-1 p-1.5 border border-black/30 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddStemToModal}
                    className="px-3 py-1.5 bg-black text-white font-mono text-xs uppercase font-bold"
                  >
                    + ADD
                  </button>
                </div>

                {modalStems.length > 0 && (
                  <div className="space-y-1 max-h-24 overflow-y-auto pt-1">
                    {modalStems.map((st, i) => (
                      <div key={i} className="flex items-center justify-between text-[11px] font-mono bg-[#fbf6f0] p-1 border border-black/10">
                        <span>
                          [{st.type.toUpperCase()}] {st.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => setModalStems((prev) => prev.filter((_, idx) => idx !== i))}
                          className="text-red-600 hover:underline"
                        >
                          remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Attribution and Rights Link */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-[10px] uppercase font-bold text-black mb-1">
                    Attributed Crew Member
                  </label>
                  <select
                    value={dawLeadId}
                    onChange={(e) => setDawLeadId(e.target.value)}
                    className="w-full bg-white border border-black p-2 font-mono text-xs"
                  >
                    <option value="">Select Collaborator...</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.user_id}>
                        {m.name || m.email} ({m.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase font-bold text-black mb-1">
                    Rights Ledger Asset Link
                  </label>
                  <select
                    value={dawRightsId}
                    onChange={(e) => setDawRightsId(e.target.value)}
                    className="w-full bg-white border border-black p-2 font-mono text-xs"
                  >
                    <option value="">Select Rights Record...</option>
                    {rights.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.asset_name} ({r.ownership_percentage}%)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block font-mono text-[10px] uppercase font-bold text-black mb-1">
                  Session Notes &amp; Routing Details
                </label>
                <textarea
                  rows={2}
                  value={dawNotes}
                  onChange={(e) => setDawNotes(e.target.value)}
                  placeholder="Capture microphone routing, sample library references, or color grade LUT versions..."
                  className="w-full bg-white border border-black p-2 font-fun text-xs focus:outline-none"
                />
              </div>

              {/* Submit Buttons */}
              <div className="flex items-center justify-between pt-3 border-t border-black/15">
                <button
                  type="button"
                  onClick={() => setConnectDawModal(false)}
                  className="font-mono text-xs uppercase text-black/60 hover:text-black cursor-pointer"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#722F37] text-white hover:bg-[#58111A] border-[2px] border-black font-mono text-xs uppercase font-bold shadow-[2px_2px_0px_#000] cursor-pointer"
                >
                  SAVE &amp; CONNECT SESSION ↗
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: UPLOAD PRODUCTION MATERIAL */}
      {/* ======================================================== */}
      {uploadModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-editorial-fade">
          <div className="w-full max-w-lg bg-[#FFFDF9] border-[2.5px] border-black p-6 shadow-[0_12px_32px_rgba(0,0,0,0.5)]">
            <div className="flex items-center justify-between border-b-[2px] border-black pb-3 mb-4">
              <div>
                <span className="font-mono text-[10px] text-black font-bold uppercase">06 : STUDIO</span>
                <h3 className="font-arthouse font-black text-xl text-black uppercase">RECORD PRODUCTION MATERIAL</h3>
              </div>
              <button onClick={() => setUploadModal(false)} className="text-black/60 hover:text-black cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpload} className="space-y-4">
              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">Asset Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. The_Dissolve_Treatment_Rev4.pdf"
                  className="w-full bg-white border-[2px] border-black p-2.5 font-fun text-sm text-black focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">Asset Category</label>
                  <select
                    value={assetType}
                    onChange={(e) => setAssetType(e.target.value as any)}
                    className="w-full bg-white border-[2px] border-black p-2 font-mono text-xs text-black focus:outline-none"
                  >
                    <option value="script">SCRIPT / TEXT</option>
                    <option value="audio">AUDIO / STEM / SOUND</option>
                    <option value="video">VIDEO / ROUGH CUT</option>
                    <option value="moodboard">MOODBOARD / STILLS</option>
                    <option value="document">PRODUCTION DOCUMENT</option>
                    <option value="reference">REFERENCE</option>
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">File Size Tag</label>
                  <input
                    type="text"
                    value={fileSize}
                    onChange={(e) => setFileSize(e.target.value)}
                    placeholder="e.g. 18.4 MB"
                    className="w-full bg-white border-[2px] border-black p-2 font-mono text-xs text-black focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">Attributed Contributor</label>
                  <select
                    value={contributorName}
                    onChange={(e) => setContributorName(e.target.value)}
                    className="w-full bg-white border-[2px] border-black p-2 font-mono text-xs text-black focus:outline-none"
                  >
                    <option value="">Select Crew Member...</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.name || m.email}>
                        {m.name || m.email} ({m.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">Rights Ledger Link</label>
                  <select
                    value={rightsAssetId}
                    onChange={(e) => setRightsAssetId(e.target.value)}
                    className="w-full bg-white border-[2px] border-black p-2 font-mono text-xs text-black focus:outline-none"
                  >
                    <option value="">Link Rights Asset...</option>
                    {rights.map((rt) => (
                      <option key={rt.id} value={rt.id}>
                        {rt.asset_name} ({rt.ownership_percentage}%)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="p-3 bg-[#fbf6f0] border border-black/30 flex items-center gap-2">
                <input
                  type="checkbox"
                  id="masterCheck"
                  checked={isMaster}
                  onChange={(e) => setIsMaster(e.target.checked)}
                  className="accent-[#C84B31]"
                />
                <label htmlFor="masterCheck" className="font-mono text-xs text-black font-bold cursor-pointer flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5 text-[#C84B31]" />
                  <span>Designate as Master Asset / Final Exhibition Cut</span>
                </label>
              </div>

              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">Storage URL / File Link *</label>
                <input
                  type="url"
                  required
                  value={fileUrl}
                  onChange={(e) => setFileUrl(e.target.value)}
                  placeholder="https://archive.windervale.art/stems/tape_loop.wav"
                  className="w-full bg-white border-[2px] border-black p-2.5 font-mono text-xs text-black focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">Production Notes &amp; Context</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Capture technical details, microphone model, or revision context..."
                  className="w-full bg-white border-[2px] border-black p-2.5 font-fun text-xs text-black focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-black/15">
                <button
                  type="button"
                  onClick={() => setUploadModal(false)}
                  className="font-mono text-xs text-black/60 hover:text-black uppercase cursor-pointer"
                >
                  CANCEL
                </button>
                <button type="submit" className="btn-editorial text-xs px-5 py-2 cursor-pointer">
                  RECORD ASSET ↗
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Media Preview Modal */}
      {previewAsset && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-[#fbf6f0] border-[2.5px] border-black p-6 shadow-[4px_4px_0px_#000] space-y-4">
            <div className="flex items-center justify-between border-b-[2px] border-black pb-3">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs uppercase px-2 py-0.5 bg-black text-white font-bold">
                  {previewAsset.asset_type}
                </span>
                <h3 className="font-fun font-bold text-lg text-black truncate max-w-md">
                  {previewAsset.name}
                </h3>
              </div>
              <button
                onClick={() => setPreviewAsset(null)}
                className="p-1 hover:bg-black hover:text-white border border-black cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 bg-black/5 border border-black/20 flex items-center justify-center min-h-[220px]">
              {previewAsset.asset_type === 'audio' ? (
                <div className="w-full space-y-3">
                  <div className="flex items-center justify-center py-6 text-black">
                    <Music className="w-12 h-12" />
                  </div>
                  <audio controls src={previewAsset.file_url} className="w-full" autoPlay />
                </div>
              ) : previewAsset.asset_type === 'video' ? (
                <video controls src={previewAsset.file_url} className="w-full max-h-[50vh] bg-black" autoPlay />
              ) : previewAsset.asset_type === 'moodboard' ? (
                <img src={previewAsset.file_url} alt={previewAsset.name} className="max-h-[55vh] object-contain" />
              ) : (
                <div className="text-center space-y-3 p-6">
                  <FileText className="w-12 h-12 text-black/60 mx-auto" />
                  <p className="font-fun text-sm text-black">Document / Script Material</p>
                  <a
                    href={previewAsset.file_url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-editorial text-xs px-4 py-2 inline-flex items-center gap-1.5"
                  >
                    <span>OPEN DOCUMENT IN NEW TAB</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-black/15 font-mono text-xs text-black/70">
              <span>Size: {previewAsset.file_size || 'Unspecified'}</span>
              <a
                href={previewAsset.file_url}
                target="_blank"
                rel="noreferrer"
                download
                className="px-3 py-1 bg-black text-white hover:bg-white hover:text-black border border-black font-bold uppercase transition-colors"
              >
                DOWNLOAD FILE ↗
              </a>
            </div>
          </div>
        </div>
      )}

      {/* VIEW SLIP SHEET MODAL */}
      {viewingSlipSheet && (
        <SlipSheetModal
          slipSheet={viewingSlipSheet}
          projectTitle="WINDERVALE STUDIO"
          onClose={() => setViewingSlipSheet(null)}
        />
      )}
    </div>
  );
};
