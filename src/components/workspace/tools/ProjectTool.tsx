import React, { useState, useEffect } from 'react';
import { Project, ProjectMember } from '../../../types';
import { api } from '../../../services/api';
import {
  FolderKanban,
  Edit3,
  Check,
  Calendar,
  Globe,
  Lock,
  Users,
  Eye,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Layers,
  FileText,
  Download,
  Copy,
  Archive,
  TrendingUp,
  Bell,
  PlusCircle,
  CheckCircle2,
  Clock,
  DollarSign,
  AlertCircle,
  Plus,
  Trash2,
  X
} from 'lucide-react';
import { MonogramSeal } from '../../common/MonogramSeal';

interface ToolProps {
  project: Project;
  members: ProjectMember[];
  userRole: 'owner' | 'member' | 'viewer';
  onEnterFocus: () => void;
  isFocusMode: boolean;
  onRefreshProject?: () => void;
  onNavigateModule?: (moduleKey: string) => void;
}

const PROJECT_TYPES = [
  'Film',
  'Music',
  'Photography',
  'Writing',
  'Visual Art',
  'Performance',
  'Publishing',
  'Exhibition',
  'Multidisciplinary',
  'Other'
];

const STATUS_OPTIONS: { id: Project['status']; label: string; stage: string }[] = [
  { id: 'idea', label: 'Idea', stage: '01 FORM' },
  { id: 'forming', label: 'Forming', stage: '01 FORM' },
  { id: 'in progress', label: 'In Production', stage: '02 MAKE' },
  { id: 'completed', label: 'Completed', stage: '03 COMMERCIALIZE' },
  { id: 'released', label: 'Released', stage: '04 ATTRIBUTE' },
  { id: 'archived', label: 'Archived', stage: '05 REMEMBER' }
];

const VISIBILITY_OPTIONS = [
  { id: 'private', label: 'Private (Lead Only)' },
  { id: 'collaborators', label: 'Collaborators Only' },
  { id: 'public', label: 'Public After Release' }
];

export const ProjectTool: React.FC<ToolProps> = ({
  project,
  members,
  userRole,
  onRefreshProject,
  onNavigateModule
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [exportingSummary, setExportingSummary] = useState(false);

  // Form states
  const [title, setTitle] = useState(project.title || '');
  const [projectType, setProjectType] = useState(project.project_type || 'Film');
  const [status, setStatus] = useState<Project['status']>(project.status || 'idea');
  const [visibility, setVisibility] = useState(project.visibility || 'private');
  const [statement, setStatement] = useState(project.statement || project.description || '');
  const [intent, setIntent] = useState(project.intent || '');
  const [format, setFormat] = useState(project.format || '');
  const [expectedOutputs, setExpectedOutputs] = useState(project.expected_outputs || '');
  const [projectOwner, setProjectOwner] = useState(project.project_owner || '');
  const [location, setLocation] = useState(project.location || '');
  const [targetDate, setTargetDate] = useState(project.target_date || '');
  const [coverImage, setCoverImage] = useState(project.cover_image || '');

  // Workspace Intelligence & Announcements State
  const [summaryData, setSummaryData] = useState<any>(null);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [announcementModal, setAnnouncementModal] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [annPriority, setAnnPriority] = useState<'normal' | 'urgent'>('normal');

  // Quick Action Modal
  const [quickActionModal, setQuickActionModal] = useState<null | 'task' | 'note' | 'milestone'>(null);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickDetail, setQuickDetail] = useState('');
  const [submittingQuick, setSubmittingQuick] = useState(false);

  useEffect(() => {
    loadIntelligence();
  }, [project.id]);

  const loadIntelligence = async () => {
    try {
      const [sumRes, annRes] = await Promise.all([
        api.getWorkspaceSummary(project.id).catch(() => null),
        api.getAnnouncements(project.id).catch(() => ({ announcements: [] }))
      ]);
      if (sumRes) setSummaryData(sumRes);
      if (annRes?.announcements) setAnnouncements(annRes.announcements);
    } catch (err) {
      console.error('Failed to load project intelligence:', err);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setSaving(true);
    try {
      await api.updateProject(project.id, {
        title,
        project_type: projectType,
        status,
        visibility: visibility as any,
        description: statement,
        statement,
        intent,
        format,
        expected_outputs: expectedOutputs,
        project_owner: projectOwner,
        location,
        target_date: targetDate,
        cover_image: coverImage
      });
      setIsEditing(false);
      onRefreshProject?.();
    } catch (err: any) {
      alert(err.message || 'Failed to update project identity');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatusChange = async (newStatus: Project['status']) => {
    if (userRole === 'viewer') return;
    try {
      await api.updateProject(project.id, { status: newStatus });
      onRefreshProject?.();
    } catch (err: any) {
      alert(err.message || 'Failed to update status');
    }
  };

  const handleDuplicate = async () => {
    if (!confirm(`Duplicate "${project.title}" into a new project workspace?`)) return;
    setDuplicating(true);
    try {
      const res = await api.duplicateProject(project.id);
      alert(`Project successfully duplicated as "${res.project.title}". You can access it in your workspace projects.`);
      onRefreshProject?.();
    } catch (err: any) {
      alert(err.message || 'Failed to duplicate project');
    } finally {
      setDuplicating(false);
    }
  };

  const handleToggleArchive = async () => {
    const isArchived = (project.status || '').toLowerCase() === 'archived';
    const nextStatus = isArchived ? 'in progress' : 'archived';
    if (!confirm(isArchived ? 'Restore this project to active production?' : 'Archive this project workspace?')) return;
    try {
      await api.updateProject(project.id, { status: nextStatus as any });
      onRefreshProject?.();
    } catch (err: any) {
      alert(err.message || 'Failed to toggle archive');
    }
  };

  const handleExportSummary = async () => {
    setExportingSummary(true);
    try {
      const data = await api.exportProjectSummary(project.id);
      const jsonStr = JSON.stringify(data, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${project.title.toLowerCase().replace(/[^a-z0-9]/g, '_')}_dossier.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      alert(err.message || 'Failed to export project summary');
    } finally {
      setExportingSummary(false);
    }
  };

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annContent.trim()) return;
    try {
      await api.createAnnouncement(project.id, {
        title: annTitle,
        content: annContent,
        priority: annPriority
      });
      setAnnTitle('');
      setAnnContent('');
      setAnnouncementModal(false);
      loadIntelligence();
    } catch (err: any) {
      alert(err.message || 'Failed to post announcement');
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    try {
      await api.deleteAnnouncement(project.id, id);
      loadIntelligence();
    } catch (err) {
      console.error(err);
    }
  };

  const handleQuickActionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    setSubmittingQuick(true);
    try {
      if (quickActionModal === 'task') {
        await api.createTask(project.id, {
          title: quickTitle,
          description: quickDetail,
          priority: 'urgent',
          status: 'todo'
        });
      } else if (quickActionModal === 'note') {
        await api.createCapture(project.id, {
          title: quickTitle,
          content: quickDetail || quickTitle,
          capture_type: 'idea'
        });
      } else if (quickActionModal === 'milestone') {
        await api.createMilestone(project.id, {
          title: quickTitle,
          due_date: new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0],
          deliverables: quickDetail
        });
      }
      setQuickTitle('');
      setQuickDetail('');
      setQuickActionModal(null);
      loadIntelligence();
      onRefreshProject?.();
    } catch (err: any) {
      alert(err.message || 'Quick action failed');
    } finally {
      setSubmittingQuick(false);
    }
  };

  const leadMember = members.find((m) => m.role === 'owner') || members[0];
  const ownerDisplayName = project.project_owner || leadMember?.name || 'Project Lead';

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-[2px] border-black pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-black font-bold">00 : PROJECT</span>
            <span className="font-mono text-[10px] text-black/60 font-bold uppercase">
              PROJECT IDENTITY, INTENT &amp; STATUS
            </span>
          </div>
          <h2 className="font-display font-black text-2xl sm:text-3xl text-black mt-1">
            PROJECT IDENTITY &amp; CHARTER
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleExportSummary}
            disabled={exportingSummary}
            className="px-3 py-1.5 border-[2px] border-black bg-white hover:bg-[#f3eae4] font-mono text-xs uppercase font-bold text-black flex items-center gap-1.5 cursor-pointer shadow-[2px_2px_0px_#000]"
            title="Download full project summary and all 13 module records"
          >
            <Download className="w-3.5 h-3.5 text-black" />
            <span>{exportingSummary ? 'EXPORTING...' : 'EXPORT DOSSIER'}</span>
          </button>

          {userRole !== 'viewer' && (
            <>
              <button
                onClick={handleDuplicate}
                disabled={duplicating}
                className="px-3 py-1.5 border-[2px] border-black bg-white hover:bg-[#f3eae4] font-mono text-xs uppercase font-bold text-black flex items-center gap-1.5 cursor-pointer shadow-[2px_2px_0px_#000]"
                title="Duplicate this project workspace"
              >
                <Copy className="w-3.5 h-3.5 text-black" />
                <span>{duplicating ? 'DUPLICATING...' : 'DUPLICATE'}</span>
              </button>

              <button
                onClick={handleToggleArchive}
                className="px-3 py-1.5 border-[2px] border-black bg-white hover:bg-[#f3eae4] font-mono text-xs uppercase font-bold text-black flex items-center gap-1.5 cursor-pointer shadow-[2px_2px_0px_#000]"
                title="Archive or restore project"
              >
                <Archive className="w-3.5 h-3.5 text-black" />
                <span>{(project.status || '').toLowerCase() === 'archived' ? 'RESTORE' : 'ARCHIVE'}</span>
              </button>

              <button
                onClick={() => setIsEditing(!isEditing)}
                className="btn-editorial text-xs px-4 py-2 flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{isEditing ? 'CANCEL EDIT' : 'EDIT CHARTER'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Lifecycle Stage Indicator Bar */}
      <div className="border-[2px] border-black bg-[#fbf6f0] p-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-black/15">
          <div>
            <span className="font-mono text-[10px] text-black/60 uppercase font-bold tracking-wider">
              PROJECT LIFECYCLE PHASE
            </span>
            <h4 className="font-fun font-bold text-sm text-black">
              FORM &rarr; MAKE &rarr; COMMERCIALIZE &rarr; ATTRIBUTE &rarr; REMEMBER
            </h4>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] font-bold text-black uppercase">
              CURRENT STATUS:
            </span>
            <span className="font-mono text-xs uppercase px-2.5 py-1 bg-black text-white font-bold border border-black">
              {project.status || 'Idea'}
            </span>
          </div>
        </div>

        {/* Quick Lifecycle Pill Selector */}
        {userRole !== 'viewer' && (
          <div className="pt-3 flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] text-black/60 uppercase font-bold mr-1">
              TRANSITION GATE:
            </span>
            {STATUS_OPTIONS.map((opt) => {
              const isActive = (project.status || 'idea').toLowerCase() === opt.id.toLowerCase();
              return (
                <button
                  key={opt.id}
                  onClick={() => handleQuickStatusChange(opt.id)}
                  className={`px-3 py-1 font-mono text-[10px] uppercase font-bold border border-black transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-black text-white border-black shadow-[2px_2px_0px_0px_#000]'
                      : 'bg-white text-black hover:bg-[#f3eae4]'
                  }`}
                >
                  {isActive && <Check className="w-2.5 h-2.5 inline mr-1" />}
                  {opt.label}
                  <span className="ml-1.5 opacity-60 text-[8px]">({opt.stage})</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Main Form or Editorial View */}
      {isEditing ? (
        <form onSubmit={handleSave} className="border-[2px] border-black bg-white p-6 space-y-6">
          <div className="border-b-[2px] border-black pb-3 flex items-center justify-between">
            <h3 className="font-fun font-bold text-lg text-black uppercase">
              Edit Project Identity &amp; Intent
            </h3>
            <span className="font-mono text-[10px] text-black/60 uppercase font-bold">
              Root Project Definition
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                Project Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full p-2.5 bg-[#fbf6f0] border-[2px] border-black font-fun text-sm text-black focus:outline-none focus:bg-white"
                placeholder="Title of creative work"
              />
            </div>

            <div>
              <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                Creative Discipline / Type *
              </label>
              <select
                value={projectType}
                onChange={(e) => setProjectType(e.target.value)}
                className="w-full p-2.5 bg-[#fbf6f0] border-[2px] border-black font-fun text-sm text-black focus:outline-none focus:bg-white"
              >
                {PROJECT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
              Project Statement (Artistic Vision)
            </label>
            <textarea
              rows={3}
              value={statement}
              onChange={(e) => setStatement(e.target.value)}
              className="w-full p-2.5 bg-[#fbf6f0] border-[2px] border-black font-fun text-sm text-black focus:outline-none focus:bg-white"
              placeholder="What is this project? Articulate its creative ethos, central narrative, or aesthetic thesis."
            />
          </div>

          <div>
            <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
              Intent / Purpose (Why does this work exist?)
            </label>
            <textarea
              rows={2}
              value={intent}
              onChange={(e) => setIntent(e.target.value)}
              className="w-full p-2.5 bg-[#fbf6f0] border-[2px] border-black font-fun text-sm text-black focus:outline-none focus:bg-white"
              placeholder="The practical or curatorial motivation behind making this work."
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                Format
              </label>
              <input
                type="text"
                value={format}
                onChange={(e) => setFormat(e.target.value)}
                className="w-full p-2.5 bg-[#fbf6f0] border-[2px] border-black font-fun text-sm text-black focus:outline-none focus:bg-white"
                placeholder="e.g. 16mm Short Film, 8-Track Vinyl LP, Hardcover Monograph"
              />
            </div>

            <div>
              <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                Expected Outputs
              </label>
              <input
                type="text"
                value={expectedOutputs}
                onChange={(e) => setExpectedOutputs(e.target.value)}
                className="w-full p-2.5 bg-[#fbf6f0] border-[2px] border-black font-fun text-sm text-black focus:outline-none focus:bg-white"
                placeholder="e.g. 4K ProRes Master, Uncompressed 24-bit WAV, Limited Edition Run of 500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                Project Lead / Owner
              </label>
              <input
                type="text"
                value={projectOwner}
                onChange={(e) => setProjectOwner(e.target.value)}
                className="w-full p-2.5 bg-[#fbf6f0] border-[2px] border-black font-fun text-sm text-black focus:outline-none focus:bg-white"
                placeholder="Name of principal lead"
              />
            </div>

            <div>
              <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                Visibility
              </label>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value)}
                className="w-full p-2.5 bg-[#fbf6f0] border-[2px] border-black font-fun text-sm text-black focus:outline-none focus:bg-white"
              >
                {VISIBILITY_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                Target Release Date
              </label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="w-full p-2.5 bg-[#fbf6f0] border-[2px] border-black font-mono text-sm text-black focus:outline-none focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
              Cover Image URL
            </label>
            <input
              type="text"
              value={coverImage}
              onChange={(e) => setCoverImage(e.target.value)}
              className="w-full p-2.5 bg-[#fbf6f0] border-[2px] border-black font-fun text-sm text-black focus:outline-none focus:bg-white"
              placeholder="https://... (URL to project poster, film still, cover art or moodboard image)"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-black/15">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="px-4 py-2 border-[2px] border-black font-mono text-xs uppercase font-bold text-black hover:bg-[#fbf6f0] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-editorial text-xs px-6 py-2 cursor-pointer font-bold"
            >
              {saving ? 'SAVING...' : 'SAVE PROJECT CHARTER'}
            </button>
          </div>
        </form>
      ) : (
        /* Editorial Project Charter & Command Center Display */
        <div className="space-y-6">
          {/* Cover Image Banner (if available) */}
          {project.cover_image && (
            <div className="border-[2.5px] border-black overflow-hidden bg-black max-h-64 shadow-[3px_3px_0px_#000]">
              <img
                src={project.cover_image}
                alt={project.title}
                className="w-full h-full object-cover max-h-64 opacity-90 hover:opacity-100 transition-opacity"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
            </div>
          )}

          {/* Quick Actions Bar */}
          {userRole !== 'viewer' && (
            <div className="bg-white border-[2px] border-black p-3.5 shadow-[2px_2px_0px_#000] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] uppercase font-bold text-black/60 tracking-wider">
                  QUICK CREATIVE ACTIONS:
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => onNavigateModule?.('CUSTOM_WORKSPACE')}
                  className="px-3 py-1 bg-[#722F37] hover:bg-[#58111A] text-white border border-black font-mono text-xs uppercase font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-[1px_1px_0px_#000]"
                  title="Open Custom Workspace (Docs, Uploads, Practice)"
                >
                  <Sparkles className="w-3 h-3 text-white" />
                  <span>✦ CUSTOM WORKSPACE</span>
                </button>
                <button
                  onClick={() => setQuickActionModal('task')}
                  className="px-3 py-1 bg-[#fbf6f0] hover:bg-black hover:text-white border border-black font-mono text-xs uppercase font-bold text-black transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>+ TASK</span>
                </button>
                <button
                  onClick={() => setQuickActionModal('note')}
                  className="px-3 py-1 bg-[#fbf6f0] hover:bg-black hover:text-white border border-black font-mono text-xs uppercase font-bold text-black transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3 h-3" />
                  <span>+ NOTE / FRAGMENT</span>
                </button>
                <button
                  onClick={() => setQuickActionModal('milestone')}
                  className="px-3 py-1 bg-[#fbf6f0] hover:bg-black hover:text-white border border-black font-mono text-xs uppercase font-bold text-black transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Clock className="w-3 h-3" />
                  <span>+ MILESTONE</span>
                </button>
                <button
                  onClick={() => setAnnouncementModal(true)}
                  className="px-3 py-1 bg-[#fbf6f0] hover:bg-black hover:text-white border border-black font-mono text-xs uppercase font-bold text-black transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Bell className="w-3 h-3" />
                  <span>+ ANNOUNCEMENT</span>
                </button>
              </div>
            </div>
          )}

          {/* Command Center Intelligence Quadrant */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Financial Overview Card */}
            <div className="border-[2px] border-black bg-white p-5 shadow-[2px_2px_0px_#000] flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between border-b border-black/15 pb-2.5 mb-3">
                  <div className="flex items-center gap-2">
                    <DollarSign className="w-4 h-4 text-black" />
                    <h4 className="font-mono text-xs uppercase font-bold text-black">
                      FINANCIAL SNAPSHOT
                    </h4>
                  </div>
                  <button
                    onClick={() => onNavigateModule?.('08_MONEY')}
                    className="font-mono text-[10px] uppercase font-bold text-black hover:underline cursor-pointer"
                  >
                    08 MONEY &rarr;
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 mb-3">
                  <div className="p-2.5 bg-[#fbf6f0] border border-black/20">
                    <span className="font-mono text-[9px] uppercase font-bold text-black/60 block">
                      Funding Raised
                    </span>
                    <span className="font-fun font-bold text-lg text-black">
                      &#8377;{summaryData?.financialOverview?.totalFunding?.toLocaleString() || 0}
                    </span>
                  </div>
                  <div className="p-2.5 bg-[#fbf6f0] border border-black/20">
                    <span className="font-mono text-[9px] uppercase font-bold text-black/60 block">
                      Approved Expenses
                    </span>
                    <span className="font-fun font-bold text-lg text-[#C84B31]">
                      &#8377;{summaryData?.financialOverview?.totalExpenses?.toLocaleString() || 0}
                    </span>
                  </div>
                  <div className="p-2.5 bg-[#fbf6f0] border border-black/20">
                    <span className="font-mono text-[9px] uppercase font-bold text-black/60 block">
                      Distributable Pool
                    </span>
                    <span className="font-fun font-bold text-lg text-[#2D7A4C]">
                      &#8377;{summaryData?.financialOverview?.distributablePool?.toLocaleString() || 0}
                    </span>
                  </div>
                  <div className="p-2.5 bg-[#fbf6f0] border border-black/20">
                    <span className="font-mono text-[9px] uppercase font-bold text-black/60 block">
                      Remaining Budget
                    </span>
                    <span className="font-fun font-bold text-lg text-black">
                      &#8377;{summaryData?.financialOverview?.remainingBudget?.toLocaleString() || 0}
                    </span>
                  </div>
                </div>
              </div>
              <p className="font-fun italic text-[11px] text-black/60">
                Ledger synced with recorded transaction receipts and contractual recoupment rules.
              </p>
            </div>

            {/* Upcoming Deadlines & Milestones Card */}
            <div className="border-[2px] border-black bg-white p-5 shadow-[2px_2px_0px_#000] flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between border-b border-black/15 pb-2.5 mb-3">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-black" />
                    <h4 className="font-mono text-xs uppercase font-bold text-black">
                      UPCOMING GATES &amp; DEADLINES
                    </h4>
                  </div>
                  <button
                    onClick={() => onNavigateModule?.('07_MILESTONES')}
                    className="font-mono text-[10px] uppercase font-bold text-black hover:underline cursor-pointer"
                  >
                    07 MILESTONES &rarr;
                  </button>
                </div>

                <div className="space-y-2 mb-3">
                  {summaryData?.upcomingMilestones && summaryData.upcomingMilestones.length > 0 ? (
                    summaryData.upcomingMilestones.slice(0, 3).map((m: any) => (
                      <div
                        key={m.id}
                        className="p-2 border border-black/20 bg-[#fbf6f0] flex items-center justify-between"
                      >
                        <div className="truncate mr-2">
                          <span className="font-fun font-bold text-xs text-black block truncate">
                            {m.title}
                          </span>
                          <span className="font-mono text-[9px] text-black/60">
                            Status: {m.status || 'Pending'}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] font-bold text-black px-1.5 py-0.5 border border-black bg-white whitespace-nowrap">
                          {m.due_date || 'No Date'}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="p-3 bg-[#fbf6f0] border border-black/10 text-center font-fun italic text-xs text-black/60">
                      No impending milestones scheduled.
                    </div>
                  )}
                </div>
              </div>

              {/* Pending Decisions & Agreements Alert */}
              <div className="pt-2 border-t border-black/10 flex items-center justify-between text-xs font-mono">
                <span className="text-black/70">
                  Pending Covenants: <strong className="text-black">{summaryData?.pendingAgreements?.length || 0}</strong>
                </span>
                <button
                  onClick={() => onNavigateModule?.('03_AGREEMENT')}
                  className="font-bold text-black hover:underline cursor-pointer text-[10px]"
                >
                  03 AGREEMENT &rarr;
                </button>
              </div>
            </div>
          </div>

          {/* Internal Announcements & Memos */}
          <div className="border-[2px] border-black bg-white p-5 shadow-[2px_2px_0px_#000]">
            <div className="flex items-center justify-between border-b border-black/15 pb-2.5 mb-3">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-black" />
                <h4 className="font-mono text-xs uppercase font-bold text-black">
                  INTERNAL PROJECT ANNOUNCEMENTS &amp; NOTICES ({announcements.length})
                </h4>
              </div>
              {userRole !== 'viewer' && (
                <button
                  onClick={() => setAnnouncementModal(true)}
                  className="font-mono text-[10px] uppercase font-bold text-black hover:underline cursor-pointer flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  <span>POST MEMO</span>
                </button>
              )}
            </div>

            {announcements.length === 0 ? (
              <p className="font-fun italic text-xs text-black/60 py-2">
                No active announcements. Use announcements to broadcast critical milestone updates, festival notifications, or production calls to your crew.
              </p>
            ) : (
              <div className="space-y-2.5">
                {announcements.map((ann) => (
                  <div
                    key={ann.id}
                    className={`p-3 border-[1.5px] border-black ${
                      ann.priority === 'urgent' ? 'bg-[#fff5f5] border-[#C84B31]' : 'bg-[#fbf6f0]'
                    } flex items-start justify-between gap-3`}
                  >
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        {ann.priority === 'urgent' && (
                          <span className="px-1.5 py-0.2 bg-[#C84B31] text-white font-mono text-[8px] uppercase font-bold">
                            URGENT
                          </span>
                        )}
                        <h5 className="font-fun font-bold text-sm text-black">
                          {ann.title}
                        </h5>
                        <span className="font-mono text-[9px] text-black/50">
                          {new Date(ann.created_at).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="font-fun text-xs text-black/85 leading-relaxed">
                        {ann.content}
                      </p>
                    </div>
                    {userRole !== 'viewer' && (
                      <button
                        onClick={() => handleDeleteAnnouncement(ann.id)}
                        className="text-black/40 hover:text-[#C84B31] p-1 cursor-pointer transition-colors"
                        title="Remove announcement"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Top Identity Block */}
          <div className="border-[2.5px] border-black bg-[#fbf6f0] p-6 shadow-[3px_3px_0px_0px_#000]">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <span className="px-2 py-0.5 bg-black text-white font-mono text-[10px] uppercase font-bold">
                {project.project_type || 'Creative Work'}
              </span>
              <span className="px-2 py-0.5 border border-black font-mono text-[10px] uppercase font-bold bg-white text-black">
                STATUS : {project.status || 'Idea'}
              </span>
              <span className="px-2 py-0.5 border border-black/40 font-mono text-[10px] uppercase text-black/70 bg-white">
                {project.visibility === 'public'
                  ? 'Public'
                  : project.visibility === 'collaborators'
                  ? 'Collaborators Only'
                  : 'Private'}
              </span>
              <span className="font-mono text-[10px] text-black/50 ml-auto uppercase">
                ID : {project.id}
              </span>
            </div>

            <h1 className="font-display font-black text-3xl sm:text-4xl text-black tracking-tight leading-tight">
              {project.title}
            </h1>

            {/* Statement */}
            <div className="mt-4 pt-4 border-t border-black/15">
              <span className="font-mono text-[9px] uppercase font-bold text-black/60 tracking-wider block mb-1">
                PROJECT STATEMENT &middot; ARTISTIC VISION
              </span>
              <p className="font-fun text-base sm:text-lg text-black leading-relaxed italic">
                &ldquo;
                {project.statement ||
                  project.description ||
                  'No artistic statement articulated yet. Click Edit Charter to document the vision for this creative work.'}
                &rdquo;
              </p>
            </div>

            {/* Intent & Purpose */}
            {project.intent && (
              <div className="mt-3 pt-3 border-t border-black/10">
                <span className="font-mono text-[9px] uppercase font-bold text-black/60 tracking-wider block mb-1">
                  INTENT &amp; PURPOSE
                </span>
                <p className="font-fun text-sm text-black/85 leading-normal">
                  {project.intent}
                </p>
              </div>
            )}
          </div>

          {/* Structured Metadata Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Format & Outputs */}
            <div className="border-[2px] border-black bg-white p-5 space-y-3">
              <div className="flex items-center gap-2 border-b border-black/15 pb-2">
                <Layers className="w-4 h-4 text-black" />
                <h4 className="font-mono text-xs uppercase font-bold text-black">
                  Format &amp; Outputs
                </h4>
              </div>
              <div>
                <span className="font-mono text-[9px] text-black/50 uppercase block font-bold">
                  Format / Medium:
                </span>
                <p className="font-fun font-bold text-sm text-black">
                  {project.format || 'Unspecified'}
                </p>
              </div>
              <div>
                <span className="font-mono text-[9px] text-black/50 uppercase block font-bold">
                  Expected Outputs:
                </span>
                <p className="font-fun text-xs text-black/80">
                  {project.expected_outputs || 'Pending definition'}
                </p>
              </div>
              {project.target_date && (
                <div className="pt-2 border-t border-black/10">
                  <span className="font-mono text-[9px] text-black/50 uppercase block font-bold">
                    Target Release:
                  </span>
                  <span className="font-mono text-xs font-bold text-black">
                    {project.target_date}
                  </span>
                </div>
              )}
            </div>

            {/* Leadership & Personnel */}
            <div className="border-[2px] border-black bg-white p-5 space-y-3">
              <div className="flex items-center gap-2 border-b border-black/15 pb-2">
                <Users className="w-4 h-4 text-black" />
                <h4 className="font-mono text-xs uppercase font-bold text-black">
                  Lead &amp; Collaborators
                </h4>
              </div>
              <div>
                <span className="font-mono text-[9px] text-black/50 uppercase block font-bold">
                  Project Lead:
                </span>
                <p className="font-fun font-bold text-sm text-black">
                  {ownerDisplayName}
                </p>
              </div>
              <div>
                <span className="font-mono text-[9px] text-black/50 uppercase block font-bold">
                  Roster Size:
                </span>
                <p className="font-fun text-xs text-black/80">
                  {members.length} Confirmed Collaborator{members.length !== 1 ? 's' : ''}
                </p>
              </div>
              <div className="pt-2 border-t border-black/10 flex items-center justify-between">
                <span className="font-mono text-[10px] text-black/60 uppercase">
                  View Full Team:
                </span>
                <button
                  onClick={() => onNavigateModule?.('01_CREW')}
                  className="font-mono text-[10px] uppercase font-bold text-black hover:underline cursor-pointer flex items-center gap-1"
                >
                  01 CREW &rarr;
                </button>
              </div>
            </div>

            {/* Operating System Connections */}
            <div className="border-[2px] border-black bg-white p-5 space-y-3">
              <div className="flex items-center gap-2 border-b border-black/15 pb-2">
                <ShieldCheck className="w-4 h-4 text-black" />
                <h4 className="font-mono text-xs uppercase font-bold text-black">
                  Operating Connections
                </h4>
              </div>
              <div className="space-y-1.5 font-mono text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-black/60">02 RIGHTS:</span>
                  <button
                    onClick={() => onNavigateModule?.('02_RIGHTS')}
                    className="font-bold text-black hover:underline cursor-pointer"
                  >
                    Ledger &rarr;
                  </button>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-black/60">03 AGREEMENT:</span>
                  <button
                    onClick={() => onNavigateModule?.('03_AGREEMENT')}
                    className="font-bold text-black hover:underline cursor-pointer"
                  >
                    Covenant &rarr;
                  </button>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-black/60">08 MONEY:</span>
                  <button
                    onClick={() => onNavigateModule?.('08_MONEY')}
                    className="font-bold text-black hover:underline cursor-pointer"
                  >
                    Waterfall &rarr;
                  </button>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-black/60">09 DISTRIBUTION:</span>
                  <button
                    onClick={() => onNavigateModule?.('09_DISTRIBUTION')}
                    className="font-bold text-black hover:underline cursor-pointer"
                  >
                    Releases &rarr;
                  </button>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-black/15">
                  <span className="text-[#722F37] font-bold">✦ WORKSPACE:</span>
                  <button
                    onClick={() => onNavigateModule?.('CUSTOM_WORKSPACE')}
                    className="font-bold text-[#722F37] hover:underline cursor-pointer"
                  >
                    Atelier &rarr;
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Editorial Project Timestamp Footnote */}
          <div className="border border-black/20 bg-[#fbf6f0] px-4 py-2.5 flex flex-wrap items-center justify-between text-black/60 font-mono text-[10px]">
            <span>
              RECORD CREATED: {new Date(project.created_at).toLocaleDateString()}
            </span>
            <span>
              LAST UPDATED: {new Date(project.updated_at).toLocaleDateString()}
            </span>
            <span>WINDERVALE CREATIVE OS : THE PROJECT IS THE UNIT</span>
          </div>
        </div>
      )}

      {/* Announcement Creation Modal */}
      {announcementModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-[#fbf6f0] border-[2.5px] border-black p-6 w-full max-w-lg shadow-[4px_4px_0px_#000] space-y-4">
            <div className="flex items-center justify-between border-b-[2px] border-black pb-2">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-black" />
                <h3 className="font-fun font-bold text-lg text-black uppercase">
                  Broadcast Project Announcement
                </h3>
              </div>
              <button
                onClick={() => setAnnouncementModal(false)}
                className="text-black/60 hover:text-black p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handlePostAnnouncement} className="space-y-4">
              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                  Memo Title *
                </label>
                <input
                  type="text"
                  required
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  className="w-full p-2.5 bg-white border-[2px] border-black font-fun text-sm text-black focus:outline-none"
                  placeholder="e.g. Rough Cut Review This Friday, Festival Submission Open"
                />
              </div>

              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                  Priority
                </label>
                <select
                  value={annPriority}
                  onChange={(e: any) => setAnnPriority(e.target.value)}
                  className="w-full p-2.5 bg-white border-[2px] border-black font-mono text-xs font-bold text-black focus:outline-none"
                >
                  <option value="normal">Normal Announcement</option>
                  <option value="urgent">Urgent / Critical Production Call</option>
                </select>
              </div>

              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                  Message Content *
                </label>
                <textarea
                  rows={4}
                  required
                  value={annContent}
                  onChange={(e) => setAnnContent(e.target.value)}
                  className="w-full p-2.5 bg-white border-[2px] border-black font-fun text-sm text-black focus:outline-none"
                  placeholder="Details for all participating collaborators..."
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-black/15">
                <button
                  type="button"
                  onClick={() => setAnnouncementModal(false)}
                  className="px-4 py-2 border-[2px] border-black font-mono text-xs uppercase font-bold text-black hover:bg-black/5 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-editorial text-xs px-6 py-2 cursor-pointer font-bold"
                >
                  POST ANNOUNCEMENT
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Action Modal (Task, Note, Milestone) */}
      {quickActionModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-[#fbf6f0] border-[2.5px] border-black p-6 w-full max-w-lg shadow-[4px_4px_0px_#000] space-y-4">
            <div className="flex items-center justify-between border-b-[2px] border-black pb-2">
              <div className="flex items-center gap-2">
                <PlusCircle className="w-4 h-4 text-black" />
                <h3 className="font-fun font-bold text-lg text-black uppercase">
                  Quick Create: {quickActionModal === 'task' ? 'Production Task' : quickActionModal === 'note' ? 'Fragment / Note' : 'Project Milestone'}
                </h3>
              </div>
              <button
                onClick={() => setQuickActionModal(null)}
                className="text-black/60 hover:text-black p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleQuickActionSubmit} className="space-y-4">
              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                  {quickActionModal === 'task' ? 'Task Summary *' : quickActionModal === 'note' ? 'Fragment Title *' : 'Milestone Title *'}
                </label>
                <input
                  type="text"
                  required
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  className="w-full p-2.5 bg-white border-[2px] border-black font-fun text-sm text-black focus:outline-none"
                  placeholder={
                    quickActionModal === 'task'
                      ? 'e.g. Color grade sequence 4'
                      : quickActionModal === 'note'
                      ? 'e.g. Dialogue inspiration overheard'
                      : 'e.g. Locked Picture Gate'
                  }
                />
              </div>

              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                  Description / Deliverables
                </label>
                <textarea
                  rows={3}
                  value={quickDetail}
                  onChange={(e) => setQuickDetail(e.target.value)}
                  className="w-full p-2.5 bg-white border-[2px] border-black font-fun text-sm text-black focus:outline-none"
                  placeholder="Additional context, notes, or expected artifacts..."
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-black/15">
                <button
                  type="button"
                  onClick={() => setQuickActionModal(null)}
                  className="px-4 py-2 border-[2px] border-black font-mono text-xs uppercase font-bold text-black hover:bg-black/5 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingQuick}
                  className="btn-editorial text-xs px-6 py-2 cursor-pointer font-bold"
                >
                  {submittingQuick ? 'RECORDING...' : 'RECORD & SAVE'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
