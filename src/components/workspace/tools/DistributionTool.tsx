import React, { useState, useEffect } from 'react';
import { DistributionRecord, ProjectMember, RightRecord, DistributionSubmission } from '../../../types';
import { api } from '../../../services/api';
import { Globe, Plus, Calendar, ExternalLink, Trash2, Maximize2, X, Film, Award, Key, Users, Sparkles, CheckCircle2, ShieldCheck, AlertTriangle, FileText, CheckSquare, Bookmark, Share2 } from 'lucide-react';

interface ToolProps {
  projectId: string;
  members: ProjectMember[];
  userRole: 'owner' | 'member' | 'viewer';
  onEnterFocus: () => void;
  isFocusMode: boolean;
}

const CATEGORIES = ['ALL', 'windervale', 'release', 'festival', 'licensing', 'audience'];

const WINDERVALE_PROGRAMS = [
  { id: 'library', name: 'Editorial Library Feature & Monograph', desc: 'In-depth monograph, editorial essay, and permanent archive publication.' },
  { id: 'anthology', name: 'Windervale Anthology & Screening Series', desc: 'Curated seasonal theatrical showcases, screenings, and community exhibitions.' },
  { id: 'vault', name: 'Permanent Repository & Master Vault', desc: 'Preservation master deposit in the permanent Windervale autonomous repository.' },
  { id: 'grant', name: 'Patron Grant & Production Award Consideration', desc: 'Review for acquisition, finishing fund, or subsequent patron grant.' },
];

export const DistributionTool: React.FC<ToolProps> = ({
  projectId, members, userRole, onEnterFocus, isFocusMode
}) => {
  const [activeMainSection, setActiveMainSection] = useState<'channels' | 'submissions' | 'press_kit'>('channels');
  const [records, setRecords] = useState<DistributionRecord[]>([]);
  const [rights, setRights] = useState<RightRecord[]>([]);
  const [submissions, setSubmissions] = useState<DistributionSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState('ALL');
  const [createModal, setCreateModal] = useState(false);
  const [submitWindervaleModal, setSubmitWindervaleModal] = useState(false);
  const [createSubmissionModal, setCreateSubmissionModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submissionSuccess, setSubmissionSuccess] = useState(false);

  // Submissions form states
  const [subName, setSubName] = useState('');
  const [subType, setSubType] = useState<'festival' | 'grant' | 'market' | 'distributor'>('festival');
  const [subDeadline, setSubDeadline] = useState('');
  const [subNotificationDate, setSubNotificationDate] = useState('');
  const [subFee, setSubFee] = useState('');
  const [subPlatformUrl, setSubPlatformUrl] = useState('');
  const [subNotes, setSubNotes] = useState('');

  // Press Kit states (persisted in localStorage per project)
  const [pressKitData, setPressKitData] = useState(() => {
    try {
      const saved = localStorage.getItem(`wv_presskit_${projectId}`);
      return saved ? JSON.parse(saved) : {
        logline: '',
        synopsis: '',
        epkUrl: '',
        stillsUrl: '',
        screenerUrl: '',
        screenerPassword: '',
        laurelsText: ''
      };
    } catch {
      return { logline: '', synopsis: '', epkUrl: '', stillsUrl: '', screenerUrl: '', screenerPassword: '', laurelsText: '' };
    }
  });

  const [checklist, setChecklist] = useState(() => {
    try {
      const saved = localStorage.getItem(`wv_dist_checklist_${projectId}`);
      return saved ? JSON.parse(saved) : {
        masterFilesReady: false,
        captionsAndSubtitles: false,
        rightsClearanceSigned: false,
        epkAndStillsAssembled: false,
        billingBlockApproved: false
      };
    } catch {
      return { masterFilesReady: false, captionsAndSubtitles: false, rightsClearanceSigned: false, epkAndStillsAssembled: false, billingBlockApproved: false };
    }
  });

  const handleUpdatePressKit = (field: string, val: string) => {
    const updated = { ...pressKitData, [field]: val };
    setPressKitData(updated);
    try {
      localStorage.setItem(`wv_presskit_${projectId}`, JSON.stringify(updated));
    } catch (e) {
      console.error(e);
    }
  };

  const handleToggleChecklist = (field: keyof typeof checklist) => {
    const updated = { ...checklist, [field]: !checklist[field] };
    setChecklist(updated);
    try {
      localStorage.setItem(`wv_dist_checklist_${projectId}`, JSON.stringify(updated));
    } catch (e) {
      console.error(e);
    }
  };

  // Standard Entry form states
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<'release' | 'festival' | 'licensing' | 'audience' | 'windervale'>('release');
  const [status, setStatus] = useState<'planned' | 'submitted' | 'selected' | 'active' | 'completed'>('planned');
  const [targetDate, setTargetDate] = useState(new Date().toISOString().split('T')[0]);
  const [platformOrPartner, setPlatformOrPartner] = useState('');
  const [territoryOrDetails, setTerritoryOrDetails] = useState('');
  const [notes, setNotes] = useState('');
  const [externalUrl, setExternalUrl] = useState('');

  // Licensing specific fields
  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [licensee, setLicensee] = useState('');
  const [duration, setDuration] = useState('1 Year');
  const [fee, setFee] = useState<number | ''>('');
  const [exclusivity, setExclusivity] = useState(false);

  // Submit to Windervale form states
  const [wvTitle, setWvTitle] = useState('');
  const [wvProgram, setWvProgram] = useState(WINDERVALE_PROGRAMS[0].name);
  const [wvFormat, setWvFormat] = useState('');
  const [wvPreviewUrl, setWvPreviewUrl] = useState('');
  const [wvStatement, setWvStatement] = useState('');
  const [wvTargetDate, setWvTargetDate] = useState(new Date().toISOString().split('T')[0]);
  const [wvConfirmed, setWvConfirmed] = useState(false);

  useEffect(() => {
    loadData();
  }, [projectId]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [distData, rightsData, subsData] = await Promise.all([
        api.getDistribution(projectId),
        api.getRights(projectId).catch(() => ({ rights: [] })),
        api.getSubmissions(projectId).catch(() => ({ submissions: [] }))
      ]);
      setRecords(distData.distribution || []);
      setRights(rightsData.rights || []);
      setSubmissions(subsData.submissions || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateSubmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subName) return;
    try {
      await api.createSubmission(projectId, {
        name: subName,
        submission_type: subType,
        deadline: subDeadline || undefined,
        notification_date: subNotificationDate || undefined,
        fee: subFee ? parseFloat(subFee) : 0,
        currency: 'INR',
        status: 'planned',
        platform_url: subPlatformUrl || undefined,
        notes: subNotes || undefined
      });
      setSubName('');
      setSubDeadline('');
      setSubNotificationDate('');
      setSubFee('');
      setSubPlatformUrl('');
      setSubNotes('');
      setCreateSubmissionModal(false);
      const res = await api.getSubmissions(projectId);
      setSubmissions(res.submissions || []);
    } catch (err) {
      console.error(err);
    }
  };

  const handleUpdateSubmissionStatus = async (id: string, currentStatus: string) => {
    const statuses: Array<'planned' | 'submitted' | 'selected' | 'rejected' | 'awarded'> = ['planned', 'submitted', 'selected', 'rejected', 'awarded'];
    const nextStatus = statuses[(statuses.indexOf(currentStatus as any) + 1) % statuses.length];
    try {
      await api.updateSubmission(projectId, id, { status: nextStatus });
      const res = await api.getSubmissions(projectId);
      setSubmissions(res.submissions || []);
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteSubmission = async (id: string) => {
    if (!confirm('Remove this submission target?')) return;
    try {
      await api.deleteSubmission(projectId, id);
      const res = await api.getSubmissions(projectId);
      setSubmissions(res.submissions || []);
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !category) return;

    try {
      await api.createDistribution(projectId, {
        title,
        category,
        status,
        target_date: targetDate,
        platform_or_partner: platformOrPartner || licensee,
        territory_or_details: territoryOrDetails,
        notes,
        external_url: externalUrl,
        asset_id: selectedAssetId || undefined,
        licensee: licensee || undefined,
        duration: duration || undefined,
        fee: fee ? Number(fee) : undefined,
        exclusivity: category === 'licensing' ? exclusivity : undefined,
        approval_status: category === 'licensing' ? 'pending' : undefined
      });
      setTitle('');
      setPlatformOrPartner('');
      setTerritoryOrDetails('');
      setNotes('');
      setExternalUrl('');
      setSelectedAssetId('');
      setLicensee('');
      setDuration('1 Year');
      setFee('');
      setExclusivity(false);
      setCreateModal(false);
      loadData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleApproveLicense = async (recordId: string) => {
    try {
      await api.approveDistribution(projectId, recordId);
      loadData();
    } catch (err) {
      console.error(err);
      alert('Failed to approve license');
    }
  };

  const handleSubmitToWindervale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wvTitle || !wvProgram) return;

    setSubmitting(true);
    try {
      await api.submitToWindervale(projectId, {
        title: wvTitle,
        program: wvProgram,
        format_details: wvFormat,
        notes: wvStatement,
        external_url: wvPreviewUrl,
        target_date: wvTargetDate
      });

      setSubmissionSuccess(true);
      setTimeout(() => {
        setSubmissionSuccess(false);
        setSubmitWindervaleModal(false);
        setWvTitle('');
        setWvFormat('');
        setWvPreviewUrl('');
        setWvStatement('');
        setWvConfirmed(false);
        loadData();
      }, 1600);
    } catch (err: any) {
      alert(err.message || 'Submission to Windervale failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Remove this distribution record?')) return;
    try {
      await api.deleteDistribution(projectId, id);
      loadData();
    } catch (err) {
      console.error(err);
    }
  };

  const filteredRecords = records.filter(r => activeCategory === 'ALL' || r.category === activeCategory);

  const getCategoryIcon = (cat: string) => {
    switch (cat) {
      case 'windervale':
        return <Sparkles className="w-3.5 h-3.5" />;
      case 'festival':
        return <Award className="w-3.5 h-3.5" />;
      case 'licensing':
        return <Key className="w-3.5 h-3.5" />;
      case 'audience':
        return <Users className="w-3.5 h-3.5" />;
      default:
        return <Film className="w-3.5 h-3.5" />;
    }
  };

  const getStatusBadge = (st: string) => {
    switch (st) {
      case 'selected':
      case 'completed':
        return 'bg-[#2D7A4C] text-white';
      case 'active':
        return 'bg-black text-white';
      case 'submitted':
        return 'bg-[#C84B31] text-white';
      default:
        return 'bg-black/10 text-black border border-black/30';
    }
  };

  const getCategoryLabel = (cat: string) => {
    switch (cat) {
      case 'windervale':
        return '✦ WINDERVALE';
      default:
        return cat;
    }
  };

  // Find linked right for cross-reference
  const selectedRight = rights.find(r => r.id === selectedAssetId);

  return (
    <div className="space-y-6">
      {/* Tool Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-[2px] border-black pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-black font-bold">09 : DISTRIBUTION</span>
            <span className="font-mono text-[10px] text-black/60 font-bold uppercase">RELEASE, FESTIVALS, LICENSING &amp; AUDIENCE</span>
          </div>
          <h2 className="font-display font-black text-2xl sm:text-3xl text-black mt-1">DISTRIBUTION &amp; OUTREACH</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {userRole !== 'viewer' && (
            <>
              <button
                onClick={() => setSubmitWindervaleModal(true)}
                className="bg-black hover:bg-white hover:text-black text-white font-mono text-xs px-3.5 py-2 border-[2px] border-black flex items-center gap-1.5 shadow-[2px_2px_0px_#000000] cursor-pointer transition-all"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>✦ SUBMIT TO WINDERVALE</span>
              </button>

              <button
                onClick={() => setCreateModal(true)}
                className="btn-editorial text-xs px-3.5 py-2 flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ ADD ENTRY</span>
              </button>
            </>
          )}

          {!isFocusMode && (
            <button
              onClick={onEnterFocus}
              className="btn-editorial text-xs px-3 py-2 flex items-center gap-1.5"
              title="Focus Mode"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">FOCUS</span>
            </button>
          )}
        </div>
      </div>

      {/* Primary Section Navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b-[2px] border-black pb-2">
        <button
          onClick={() => setActiveMainSection('channels')}
          className={`px-3.5 py-1.5 font-mono text-xs uppercase font-bold border-[2px] border-black cursor-pointer transition-colors ${
            activeMainSection === 'channels'
              ? 'bg-black text-white shadow-[2px_2px_0px_#000]'
              : 'bg-[#fbf6f0] text-black hover:bg-white'
          }`}
        >
          ACTIVE CHANNELS &amp; LICENSING ({records.length})
        </button>
        <button
          onClick={() => setActiveMainSection('submissions')}
          className={`px-3.5 py-1.5 font-mono text-xs uppercase font-bold border-[2px] border-black cursor-pointer transition-colors ${
            activeMainSection === 'submissions'
              ? 'bg-black text-white shadow-[2px_2px_0px_#000]'
              : 'bg-[#fbf6f0] text-black hover:bg-white'
          }`}
        >
          FESTIVALS &amp; OPPORTUNITY PIPELINE ({submissions.length})
        </button>
        <button
          onClick={() => setActiveMainSection('press_kit')}
          className={`px-3.5 py-1.5 font-mono text-xs uppercase font-bold border-[2px] border-black cursor-pointer transition-colors ${
            activeMainSection === 'press_kit'
              ? 'bg-black text-white shadow-[2px_2px_0px_#000]'
              : 'bg-[#fbf6f0] text-black hover:bg-white'
          }`}
        >
          PRESS KIT &amp; DELIVERABLES LOCKER
        </button>
      </div>

      {/* SECTION 1: ACTIVE CHANNELS & LICENSING */}
      {activeMainSection === 'channels' && (
        <div className="space-y-6">
          {/* Windervale Curation Desk Submission Station Banner */}
          <div className="border-[2.5px] border-black bg-[#FFFDF9] p-5 shadow-[4px_4px_0px_#000000] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[9px] bg-black text-white px-2 py-0.5 font-bold uppercase">
                  WINDERVALE CURATION &middot; DIRECT DISTRIBUTION
                </span>
                <span className="font-mono text-[9px] text-black/60 font-bold uppercase">
                  EDITORIAL INTAKE DESK
                </span>
              </div>
              <h3 className="font-arthouse font-black text-lg text-black uppercase">
                SUBMIT WORK TO WINDERVALE
              </h3>
              <p className="font-fun text-xs text-black/75 max-w-2xl">
                Submit finished cuts, manuscripts, prints, or master files directly to the Windervale Editorial Board for archival preservation, quarterly screenings, or library publication.
              </p>
            </div>
            {userRole !== 'viewer' && (
              <button
                onClick={() => setSubmitWindervaleModal(true)}
                className="shrink-0 bg-black hover:bg-white hover:text-black text-white font-mono text-xs uppercase font-bold px-4 py-2.5 border-[2px] border-black cursor-pointer transition-colors shadow-[2px_2px_0px_#000] flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-white" />
                <span>SUBMIT WORK NOW &rarr;</span>
              </button>
            )}
          </div>

          {/* Category Tabs */}
          <div className="flex flex-wrap items-center gap-2 border-b-[2px] border-black pb-3">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1 text-xs font-mono font-bold uppercase transition-all ${
                  activeCategory === cat
                    ? 'bg-black text-white border-[2px] border-black'
                    : 'bg-[#fbf6f0] text-black border-[2px] border-black/30 hover:border-black'
                }`}
              >
                {getCategoryLabel(cat)}
              </button>
            ))}
          </div>

          {/* Records Listing */}
          {loading ? (
            <div className="py-12 text-center font-mono text-xs text-black/60 animate-pulse">
              LOADING DISTRIBUTION RECORDS...
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="border-[2.5px] border-dashed border-black/30 p-8 text-center space-y-3 bg-[#fbf6f0]">
              <Globe className="w-8 h-8 text-black/40 mx-auto" />
              <p className="font-fun text-sm text-black/70">
                No distribution or release records registered under {activeCategory === 'ALL' ? 'this project' : activeCategory}.
              </p>
              {userRole !== 'viewer' && (
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    onClick={() => setSubmitWindervaleModal(true)}
                    className="bg-black text-white font-mono text-xs px-4 py-1.5 border-[2px] border-black hover:bg-white hover:text-black cursor-pointer transition-colors"
                  >
                    ✦ SUBMIT WORK TO WINDERVALE
                  </button>
                  <button
                    onClick={() => setCreateModal(true)}
                    className="btn-editorial text-xs px-4 py-1.5 cursor-pointer"
                  >
                    + RECORD OTHER DISTRIBUTION
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredRecords.map((r) => {
                const isWv = r.category === 'windervale';
                const isLicensing = r.category === 'licensing';
                const linkedRight = rights.find(rt => rt.id === r.asset_id);

                return (
                  <div
                    key={r.id}
                    className={`border-[2.5px] border-black bg-[#FFFDF9] p-5 space-y-3 relative group flex flex-col justify-between ${
                      isWv ? 'border-l-[6px] border-l-black' : ''
                    } ${isLicensing ? 'border-l-[6px] border-l-[#2D7A4C]' : ''}`}
                  >
                    <div>
                      <div className="flex items-center justify-between border-b border-black/15 pb-2">
                        <div className="flex items-center gap-1.5">
                          <span className="p-1 bg-black text-white">
                            {getCategoryIcon(r.category)}
                          </span>
                          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-black">
                            {isWv ? '✦ WINDERVALE CURATION' : r.category}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {isLicensing && r.approval_status && (
                            <span className={`font-mono text-[9px] uppercase font-bold px-2 py-0.5 border ${
                              r.approval_status === 'approved'
                                ? 'bg-[#2D7A4C]/10 text-[#2D7A4C] border-[#2D7A4C]'
                                : 'bg-[#C84B31]/10 text-[#C84B31] border-[#C84B31]'
                            }`}>
                              {r.approval_status === 'approved' ? '✓ APPROVED' : '⚠ APPROVAL PENDING'}
                            </span>
                          )}
                          <span className={`font-mono text-[9px] uppercase font-bold px-2 py-0.5 ${getStatusBadge(r.status)}`}>
                            {r.status}
                          </span>
                        </div>
                      </div>

                      <h3 className="font-arthouse font-bold text-base text-black mt-2 leading-tight">
                        {r.title}
                      </h3>

                      {(r.platform_or_partner || r.licensee) && (
                        <p className="font-mono text-xs text-black/80 font-bold mt-1">
                          {isLicensing ? 'Licensee' : 'Partner / Platform'}: {r.licensee || r.platform_or_partner}
                        </p>
                      )}

                      {r.territory_or_details && (
                        <p className="font-fun italic text-xs text-black/70 mt-1">
                          Territory / Program: {r.territory_or_details}
                        </p>
                      )}

                      {/* Licensing Cross-Reference Badge */}
                      {isLicensing && (
                        <div className="mt-2.5 p-2 bg-[#fbf6f0] border border-black/20 text-xs font-mono space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-black/60 font-bold">RIGHTS STATUS:</span>
                            <span className="text-[#2D7A4C] font-bold flex items-center gap-1">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              {linkedRight ? linkedRight.asset_name : 'Project Master Rights'}
                            </span>
                          </div>
                          {r.fee && (
                            <div className="flex items-center justify-between">
                              <span className="text-black/60">LICENSING FEE:</span>
                              <span className="font-bold">₹{r.fee.toLocaleString()}</span>
                            </div>
                          )}
                          {r.duration && (
                            <div className="flex items-center justify-between">
                              <span className="text-black/60">DURATION:</span>
                              <span>{r.duration}</span>
                            </div>
                          )}
                          {r.exclusivity !== undefined && (
                            <div className="flex items-center justify-between">
                              <span className="text-black/60">TERMS:</span>
                              <span className="font-bold">{r.exclusivity ? 'EXCLUSIVE' : 'NON-EXCLUSIVE'}</span>
                            </div>
                          )}
                        </div>
                      )}

                      {r.notes && (
                        <p className="font-fun text-xs text-black/85 leading-relaxed mt-2 pt-2 border-t border-black/10 whitespace-pre-line">
                          {r.notes}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-black/15 flex items-center justify-between font-mono text-[10px] text-black/60">
                      <div className="flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-black/40" />
                        <span>{r.target_date || 'Date Unscheduled'}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        {isLicensing && r.approval_status === 'pending' && userRole !== 'viewer' && (
                          <button
                            onClick={() => handleApproveLicense(r.id)}
                            className="bg-[#2D7A4C] hover:bg-black text-white font-mono text-[10px] uppercase font-bold px-2 py-1 border border-black cursor-pointer transition-colors flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>APPROVE LICENSE</span>
                          </button>
                        )}

                        {r.external_url && (
                          <a
                            href={r.external_url}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1 hover:text-black transition-colors"
                            title="Open Preview or External URL"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        {userRole !== 'viewer' && (
                          <button
                            onClick={() => handleDelete(r.id)}
                            className="p-1 hover:text-[#C84B31] transition-colors cursor-pointer"
                            title="Delete record"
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

      {/* SECTION 2: FESTIVALS & OPPORTUNITY PIPELINE */}
      {activeMainSection === 'submissions' && (
        <div className="space-y-6">
          <div className="border-[2.5px] border-black bg-white p-5 shadow-[3px_3px_0px_#000] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="font-mono text-[9px] uppercase font-bold text-black/60 block">
                COMPETITIONS, GRANTS &amp; BUYER ENCOUNTERS
              </span>
              <h3 className="font-display font-black text-xl text-black">
                Festivals &amp; Opportunity Pipeline
              </h3>
              <p className="font-fun text-xs text-black/70 mt-0.5">
                Track open calls, submission deadlines, application entry fees, and notification dates.
              </p>
            </div>
            {userRole !== 'viewer' && (
              <button
                onClick={() => setCreateSubmissionModal(true)}
                className="btn-editorial text-xs px-3.5 py-2 flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ ADD OPPORTUNITY / SUBMISSION</span>
              </button>
            )}
          </div>

          {/* Metrics summary */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 font-mono text-xs">
            <div className="p-3.5 bg-white border-[2px] border-black shadow-[2px_2px_0px_#000]">
              <span className="text-[10px] text-black/60 font-bold uppercase block">TARGETS TRACKED</span>
              <span className="text-xl font-bold text-black mt-1 block">{submissions.length}</span>
            </div>
            <div className="p-3.5 bg-white border-[2px] border-black shadow-[2px_2px_0px_#000]">
              <span className="text-[10px] text-black/60 font-bold uppercase block">SUBMISSIONS LODGED</span>
              <span className="text-xl font-bold text-[#C84B31] mt-1 block">
                {submissions.filter(s => s.status === 'submitted').length}
              </span>
            </div>
            <div className="p-3.5 bg-white border-[2px] border-black shadow-[2px_2px_0px_#000]">
              <span className="text-[10px] text-black/60 font-bold uppercase block">SELECTED / AWARDED</span>
              <span className="text-xl font-bold text-[#2D7A4C] mt-1 block">
                {submissions.filter(s => s.status === 'selected' || s.status === 'awarded').length}
              </span>
            </div>
            <div className="p-3.5 bg-white border-[2px] border-black shadow-[2px_2px_0px_#000]">
              <span className="text-[10px] text-black/60 font-bold uppercase block">ENTRY FEES INVESTED</span>
              <span className="text-xl font-bold text-black mt-1 block">
                ₹{submissions.reduce((acc, s) => acc + (s.fee || 0), 0).toLocaleString()}
              </span>
            </div>
          </div>

          {/* Submissions List */}
          {submissions.length === 0 ? (
            <div className="border-[2.5px] border-dashed border-black/30 p-8 text-center space-y-3 bg-[#fbf6f0]">
              <Award className="w-8 h-8 text-black/40 mx-auto" />
              <p className="font-fun text-sm text-black/70">
                No festivals, grants, or submission targets logged yet.
              </p>
              {userRole !== 'viewer' && (
                <button
                  onClick={() => setCreateSubmissionModal(true)}
                  className="btn-editorial text-xs px-4 py-1.5 cursor-pointer"
                >
                  + RECORD FIRST SUBMISSION TARGET
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {submissions.map((s) => (
                <div key={s.id} className="p-4 bg-white border-[2px] border-black shadow-[2px_2px_0px_#000] space-y-3 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between border-b border-black/15 pb-2">
                      <span className="font-mono text-[9px] uppercase px-1.5 py-0.5 bg-black text-white font-bold">
                        {s.submission_type}
                      </span>
                      <button
                        onClick={() => handleUpdateSubmissionStatus(s.id, s.status)}
                        className={`font-mono text-[9px] uppercase font-bold px-2 py-0.5 border border-black cursor-pointer ${
                          s.status === 'awarded' || s.status === 'selected'
                            ? 'bg-[#2D7A4C] text-white'
                            : s.status === 'submitted'
                            ? 'bg-[#C84B31] text-white'
                            : s.status === 'rejected'
                            ? 'bg-zinc-300 text-black'
                            : 'bg-white text-black'
                        }`}
                        title="Click to cycle status: planned -> submitted -> selected -> rejected -> awarded"
                      >
                        {s.status.toUpperCase()}
                      </button>
                    </div>

                    <h4 className="font-fun font-bold text-base text-black mt-2">
                      {s.name}
                    </h4>

                    <div className="grid grid-cols-2 gap-2 mt-2 font-mono text-[10px] text-black/75 bg-[#fbf6f0] p-2 border border-black/15">
                      <div>
                        <span className="text-black/50 block">DEADLINE:</span>
                        <span className="font-bold">{s.deadline || 'Unscheduled'}</span>
                      </div>
                      <div>
                        <span className="text-black/50 block">NOTIFICATIONS:</span>
                        <span className="font-bold">{s.notification_date || 'TBD'}</span>
                      </div>
                      <div>
                        <span className="text-black/50 block">ENTRY FEE:</span>
                        <span className="font-bold">{s.currency || 'INR'} {s.fee ? s.fee.toLocaleString() : '0 (Free)'}</span>
                      </div>
                      <div>
                        <span className="text-black/50 block">STATUS CYCLE:</span>
                        <span className="font-bold">{s.status}</span>
                      </div>
                    </div>

                    {s.notes && (
                      <p className="font-fun text-xs text-black/80 mt-2 whitespace-pre-line italic">
                        "{s.notes}"
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-black/15 flex items-center justify-between">
                    {s.platform_url ? (
                      <a
                        href={s.platform_url}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono text-[10px] text-black underline flex items-center gap-1 hover:text-[#C84B31]"
                      >
                        <span>PORTAL LINK</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : <span />}

                    {userRole !== 'viewer' && (
                      <button
                        onClick={() => handleDeleteSubmission(s.id)}
                        className="text-black/40 hover:text-[#C84B31] p-1 cursor-pointer"
                        title="Remove Target"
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

      {/* SECTION 3: PRESS KIT & ASSET LOCKER */}
      {activeMainSection === 'press_kit' && (
        <div className="space-y-6">
          <div className="border-[2.5px] border-black bg-white p-5 shadow-[3px_3px_0px_#000]">
            <span className="font-mono text-[9px] uppercase font-bold text-black/60 block">
              OUTREACH PACKAGES &amp; QUALITY VERIFICATION
            </span>
            <h3 className="font-display font-black text-xl text-black">
              Electronic Press Kit (EPK) &amp; Release Locker
            </h3>
            <p className="font-fun text-xs text-black/70 mt-0.5">
              Secure, centralized repository for promotional copy, hi-res media assets, festival screeners, and release readiness gates.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left: Editorial Copy & Laurels */}
            <div className="border-[2px] border-black bg-white p-5 space-y-4 shadow-[2px_2px_0px_#000]">
              <div className="border-b border-black/15 pb-2">
                <h4 className="font-fun font-bold text-sm uppercase text-black">
                  Project Editorial Dossier
                </h4>
                <span className="font-mono text-[10px] text-black/60">Standardised festival &amp; PR copy</span>
              </div>

              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                  Logline (One-sentence premise)
                </label>
                <textarea
                  rows={2}
                  value={pressKitData.logline}
                  onChange={(e) => handleUpdatePressKit('logline', e.target.value)}
                  placeholder="In a desolate border station, an archivist discovers an uncatalogued radio frequency..."
                  className="w-full p-2.5 bg-[#fbf6f0] border-[2px] border-black font-fun text-xs text-black focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                  Official Short Synopsis
                </label>
                <textarea
                  rows={4}
                  value={pressKitData.synopsis}
                  onChange={(e) => handleUpdatePressKit('synopsis', e.target.value)}
                  placeholder="Standard 150-word synopsis for catalog printing and festival programs..."
                  className="w-full p-2.5 bg-[#fbf6f0] border-[2px] border-black font-fun text-xs text-black focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                  Festival Laurels &amp; Critical Quotes
                </label>
                <textarea
                  rows={3}
                  value={pressKitData.laurelsText}
                  onChange={(e) => handleUpdatePressKit('laurelsText', e.target.value)}
                  placeholder="Official Selection - Rotterdam 2026; 'A mesmerizing exploration' - Cahiers du Cinema..."
                  className="w-full p-2.5 bg-[#fbf6f0] border-[2px] border-black font-fun text-xs text-black focus:outline-none"
                />
              </div>
            </div>

            {/* Right: Asset Vault Links & Quality Gates */}
            <div className="space-y-6">
              <div className="border-[2px] border-black bg-white p-5 space-y-4 shadow-[2px_2px_0px_#000]">
                <div className="border-b border-black/15 pb-2">
                  <h4 className="font-fun font-bold text-sm uppercase text-black">
                    Outreach Asset Links
                  </h4>
                  <span className="font-mono text-[10px] text-black/60">Press kit PDF, stills vault, and screener</span>
                </div>

                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Master Electronic Press Kit (EPK) URL
                  </label>
                  <input
                    type="url"
                    value={pressKitData.epkUrl}
                    onChange={(e) => handleUpdatePressKit('epkUrl', e.target.value)}
                    placeholder="https://drive.google.com/... or public cloud link"
                    className="w-full p-2 bg-[#fbf6f0] border-[2px] border-black font-fun text-xs text-black focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Hi-Res Production Stills &amp; Key Art Folder
                  </label>
                  <input
                    type="url"
                    value={pressKitData.stillsUrl}
                    onChange={(e) => handleUpdatePressKit('stillsUrl', e.target.value)}
                    placeholder="https://... 300DPI press stills link"
                    className="w-full p-2 bg-[#fbf6f0] border-[2px] border-black font-fun text-xs text-black focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                      Private Screener Link
                    </label>
                    <input
                      type="url"
                      value={pressKitData.screenerUrl}
                      onChange={(e) => handleUpdatePressKit('screenerUrl', e.target.value)}
                      placeholder="https://vimeo.com/..."
                      className="w-full p-2 bg-[#fbf6f0] border-[2px] border-black font-fun text-xs text-black focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                      Screener Password
                    </label>
                    <input
                      type="text"
                      value={pressKitData.screenerPassword}
                      onChange={(e) => handleUpdatePressKit('screenerPassword', e.target.value)}
                      placeholder="e.g. preview2026"
                      className="w-full p-2 bg-[#fbf6f0] border-[2px] border-black font-mono text-xs text-black focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Release Quality Gates */}
              <div className="border-[2px] border-black bg-white p-5 space-y-3 shadow-[2px_2px_0px_#000]">
                <div className="border-b border-black/15 pb-2">
                  <h4 className="font-fun font-bold text-sm uppercase text-black">
                    Release Quality Verification Gates
                  </h4>
                  <span className="font-mono text-[10px] text-black/60">Critical checklist prior to distribution</span>
                </div>

                <div className="space-y-2 font-mono text-xs">
                  <label className="flex items-center gap-2.5 cursor-pointer p-2 bg-[#fbf6f0] border border-black/20 hover:bg-white">
                    <input
                      type="checkbox"
                      checked={checklist.masterFilesReady}
                      onChange={() => handleToggleChecklist('masterFilesReady')}
                      className="w-4 h-4 accent-black"
                    />
                    <span className="font-bold">Master ProRes / High-Resolution DCP / Print Master verified</span>
                  </label>

                  <label className="flex items-center gap-2.5 cursor-pointer p-2 bg-[#fbf6f0] border border-black/20 hover:bg-white">
                    <input
                      type="checkbox"
                      checked={checklist.captionsAndSubtitles}
                      onChange={() => handleToggleChecklist('captionsAndSubtitles')}
                      className="w-4 h-4 accent-black"
                    />
                    <span className="font-bold">Closed captions &amp; English subtitles (.srt / .vtt) checked</span>
                  </label>

                  <label className="flex items-center gap-2.5 cursor-pointer p-2 bg-[#fbf6f0] border border-black/20 hover:bg-white">
                    <input
                      type="checkbox"
                      checked={checklist.rightsClearanceSigned}
                      onChange={() => handleToggleChecklist('rightsClearanceSigned')}
                      className="w-4 h-4 accent-black"
                    />
                    <span className="font-bold">Third-party music &amp; archival clearances verified in 02 RIGHTS</span>
                  </label>

                  <label className="flex items-center gap-2.5 cursor-pointer p-2 bg-[#fbf6f0] border border-black/20 hover:bg-white">
                    <input
                      type="checkbox"
                      checked={checklist.billingBlockApproved}
                      onChange={() => handleToggleChecklist('billingBlockApproved')}
                      className="w-4 h-4 accent-black"
                    />
                    <span className="font-bold">Credit billing block &amp; legal title cards approved in 10 CREDITS</span>
                  </label>

                  <label className="flex items-center gap-2.5 cursor-pointer p-2 bg-[#fbf6f0] border border-black/20 hover:bg-white">
                    <input
                      type="checkbox"
                      checked={checklist.epkAndStillsAssembled}
                      onChange={() => handleToggleChecklist('epkAndStillsAssembled')}
                      className="w-4 h-4 accent-black"
                    />
                    <span className="font-bold">EPK package and 300 DPI horizontal/vertical stills assembled</span>
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Submit Work to Windervale Modal */}
      {submitWindervaleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-editorial-fade">
          <div className="border-[2.5px] border-black bg-[#FFFDF9] max-w-lg w-full p-6 space-y-4 shadow-[0_12px_32px_rgba(0,0,0,0.5)] max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b-[2px] border-black pb-3">
              <div>
                <span className="font-mono text-[10px] text-black font-bold uppercase">
                  09 : DISTRIBUTION : DIRECT CURATION INTAKE
                </span>
                <h3 className="font-arthouse font-black text-xl text-black uppercase">
                  SUBMIT WORK TO WINDERVALE
                </h3>
              </div>
              <button
                onClick={() => setSubmitWindervaleModal(false)}
                className="p-1 text-black/60 hover:text-black cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {submissionSuccess ? (
              <div className="py-10 text-center space-y-3 bg-[#fbf6f0] border-[2px] border-black p-6">
                <CheckCircle2 className="w-10 h-10 text-[#2D7A4C] mx-auto animate-bounce" />
                <h4 className="font-arthouse font-black text-lg text-black uppercase">
                  WORK TRANSMITTED TO WINDERVALE
                </h4>
                <p className="font-fun text-xs text-black/75 max-w-md mx-auto">
                  Your work has been formally submitted to the Windervale Editorial Board. A permanent record has been placed into your distribution ledger.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmitToWindervale} className="space-y-4">
                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Work Title / Master Cut Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. The Dissolve (Festival Exhibition Cut)"
                    value={wvTitle}
                    onChange={(e) => setWvTitle(e.target.value)}
                    className="w-full p-2.5 bg-white border-[2px] border-black font-fun text-sm text-black focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Windervale Program / Destination Track *
                  </label>
                  <select
                    value={wvProgram}
                    onChange={(e) => setWvProgram(e.target.value)}
                    className="w-full p-2.5 bg-white border-[2px] border-black font-mono text-xs text-black focus:outline-none"
                  >
                    {WINDERVALE_PROGRAMS.map((prog) => (
                      <option key={prog.id} value={prog.name}>
                        {prog.name}
                      </option>
                    ))}
                  </select>
                  <p className="font-fun italic text-[11px] text-black/60 mt-1">
                    {WINDERVALE_PROGRAMS.find(p => p.name === wvProgram)?.desc}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                      Format &amp; Master Medium
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 16mm Telecine, 4K DCP, Letterpress"
                      value={wvFormat}
                      onChange={(e) => setWvFormat(e.target.value)}
                      className="w-full p-2 bg-white border-[2px] border-black font-fun text-sm text-black focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                      Target Release / Premiere Date
                    </label>
                    <input
                      type="date"
                      value={wvTargetDate}
                      onChange={(e) => setWvTargetDate(e.target.value)}
                      className="w-full p-2 bg-white border-[2px] border-black font-mono text-xs text-black focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Secure Preview URL / Master Drive Link
                  </label>
                  <input
                    type="url"
                    placeholder="https://vimeo.com/... or Google Drive master link"
                    value={wvPreviewUrl}
                    onChange={(e) => setWvPreviewUrl(e.target.value)}
                    className="w-full p-2 bg-white border-[2px] border-black font-mono text-xs text-black focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Curatorial Statement &amp; Intent
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Describe the artistic intent, collaborative process, or why this work belongs in the Windervale archive..."
                    value={wvStatement}
                    onChange={(e) => setWvStatement(e.target.value)}
                    className="w-full p-2.5 bg-white border-[2px] border-black font-fun text-sm text-black focus:outline-none"
                  />
                </div>

                <div className="p-3 bg-[#fbf6f0] border-[1.5px] border-black flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    id="wvConfirm"
                    required
                    checked={wvConfirmed}
                    onChange={(e) => setWvConfirmed(e.target.checked)}
                    className="mt-0.5 accent-black"
                  />
                  <label htmlFor="wvConfirm" className="font-fun text-xs text-black/80 leading-snug cursor-pointer">
                    I confirm that this submission is cleared by project collaborators (01 CREW) and covenants (03 AGREEMENT) for Windervale editorial consideration.
                  </label>
                </div>

                <div className="pt-2 flex items-center justify-end gap-3 border-t border-black/15">
                  <button
                    type="button"
                    onClick={() => setSubmitWindervaleModal(false)}
                    className="px-4 py-2 border border-black font-mono text-xs uppercase text-black hover:bg-black/5 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="bg-black hover:bg-white hover:text-black text-white font-mono text-xs uppercase font-bold px-5 py-2.5 border-[2px] border-black cursor-pointer transition-colors shadow-[2px_2px_0px_#000000] flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{submitting ? 'TRANSMITTING...' : 'TRANSMIT WORK TO WINDERVALE &rarr;'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Standard Creation Modal with Rights Cross-Reference */}
      {createModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-editorial-fade">
          <div className="border-[2.5px] border-black bg-[#FFFDF9] max-w-lg w-full p-6 space-y-4 shadow-[0_12px_32px_rgba(0,0,0,0.5)] max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b-[2px] border-black pb-3">
              <div>
                <span className="font-mono text-[10px] text-black font-bold uppercase">
                  RECORD ENTRY
                </span>
                <h3 className="font-arthouse font-black text-lg text-black uppercase">
                  ADD DISTRIBUTION ITEM
                </h3>
              </div>
              <button
                onClick={() => setCreateModal(false)}
                className="p-1 text-black/60 hover:text-black cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                  Title &middot; Entry Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Venice Biennale Screening, Criterion Channel Release, Non-Exclusive VOD"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full p-2.5 bg-white border-[2px] border-black font-fun text-sm text-black focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Category *
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as any)}
                    className="w-full p-2 bg-white border-[2px] border-black font-mono text-xs text-black focus:outline-none"
                  >
                    <option value="release">Release &middot; Screenings &middot; Premieres</option>
                    <option value="festival">Festivals &middot; Submissions</option>
                    <option value="licensing">Licensing &middot; Territories</option>
                    <option value="audience">Audience &middot; Distribution Channels</option>
                    <option value="windervale">Windervale &middot; Official Platform Submission &middot; Archive</option>
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Status *
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as any)}
                    className="w-full p-2 bg-white border-[2px] border-black font-mono text-xs text-black focus:outline-none"
                  >
                    <option value="planned">Planned &middot; Pipeline</option>
                    <option value="submitted">Submitted &middot; In Review</option>
                    <option value="selected">Selected &middot; Accepted</option>
                    <option value="active">Active &middot; Currently Streaming/Live</option>
                    <option value="completed">Completed &middot; Archived</option>
                  </select>
                </div>
              </div>

              {/* Rights Cross-Reference Check Panel when Licensing is chosen */}
              {category === 'licensing' && (
                <div className="p-3 bg-[#fbf6f0] border-[2px] border-[#2D7A4C] space-y-3">
                  <div className="flex items-center gap-1.5 text-[#2D7A4C] font-mono text-xs font-bold uppercase">
                    <ShieldCheck className="w-4 h-4" />
                    <span>02 RIGHTS CROSS-REFERENCE CHECK</span>
                  </div>

                  <div>
                    <label className="block font-mono text-[10px] uppercase font-bold text-black mb-1">
                      Target Creative Asset in Rights Ledger:
                    </label>
                    <select
                      value={selectedAssetId}
                      onChange={(e) => setSelectedAssetId(e.target.value)}
                      className="w-full p-2 bg-white border border-black font-mono text-xs text-black focus:outline-none"
                    >
                      <option value="">Entire Project Master Rights</option>
                      {rights.map(rt => (
                        <option key={rt.id} value={rt.id}>
                          {rt.asset_name} ({rt.asset_type}) &middot; {rt.ownership_percentage}%
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedRight && (
                    <div className="text-[11px] font-mono bg-white p-2 border border-black/20 space-y-1">
                      <div className="flex justify-between">
                        <span className="text-black/60">Asset Territory:</span>
                        <span className="font-bold">{selectedRight.territory || 'Worldwide'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-black/60">Asset Exclusivity:</span>
                        <span className="font-bold">{selectedRight.exclusivity || 'Non-Exclusive'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-black/60">Licensing Permission:</span>
                        <span className="text-[#2D7A4C] font-bold">
                          {Array.isArray(selectedRight.permissions) && selectedRight.permissions.includes('license')
                            ? '✓ PERMITTED'
                            : 'RESTRICTED'}
                        </span>
                      </div>
                      {selectedRight.restrictions && (
                        <div className="text-[#C84B31] font-fun italic pt-1 border-t border-black/10">
                          Restriction: {selectedRight.restrictions}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block font-mono text-[10px] uppercase font-bold text-black mb-1">
                        Licensee
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. MUBI"
                        value={licensee}
                        onChange={(e) => setLicensee(e.target.value)}
                        className="w-full p-1.5 bg-white border border-black font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-mono text-[10px] uppercase font-bold text-black mb-1">
                        Fee (₹)
                      </label>
                      <input
                        type="number"
                        placeholder="e.g. 50000"
                        value={fee}
                        onChange={(e) => setFee(e.target.value ? Number(e.target.value) : '')}
                        className="w-full p-1.5 bg-white border border-black font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-mono text-[10px] uppercase font-bold text-black mb-1">
                        Duration
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. 2 Years"
                        value={duration}
                        onChange={(e) => setDuration(e.target.value)}
                        className="w-full p-1.5 bg-white border border-black font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="checkbox"
                      id="exclusivityCheck"
                      checked={exclusivity}
                      onChange={(e) => setExclusivity(e.target.checked)}
                      className="accent-[#2D7A4C]"
                    />
                    <label htmlFor="exclusivityCheck" className="font-mono text-xs text-black cursor-pointer font-bold">
                      Grant Exclusive License
                    </label>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Target Date
                  </label>
                  <input
                    type="date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    className="w-full p-2 bg-white border-[2px] border-black font-mono text-xs text-black focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Partner / Platform / Venue
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. MUBI, A24, Film Forum, Windervale"
                    value={platformOrPartner}
                    onChange={(e) => setPlatformOrPartner(e.target.value)}
                    className="w-full p-2 bg-white border-[2px] border-black font-fun text-sm text-black focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                  Territory / Scope / Terms
                </label>
                <input
                  type="text"
                  placeholder="e.g. Worldwide Non-Exclusive, North America Theatrical"
                  value={territoryOrDetails}
                  onChange={(e) => setTerritoryOrDetails(e.target.value)}
                  className="w-full p-2.5 bg-white border-[2px] border-black font-fun text-sm text-black focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                  Notes &middot; Strategy
                </label>
                <textarea
                  rows={3}
                  placeholder="Distribution notes, submission requirements, deliverables, or audience metrics..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full p-2.5 bg-white border-[2px] border-black font-fun text-sm text-black focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                  External URL (Optional)
                </label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  className="w-full p-2 bg-white border-[2px] border-black font-mono text-xs text-black focus:outline-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3 border-t border-black/15">
                <button
                  type="button"
                  onClick={() => setCreateModal(false)}
                  className="px-4 py-2 border border-black font-mono text-xs uppercase text-black hover:bg-black/5 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-editorial text-xs px-5 py-2 cursor-pointer"
                >
                  + SAVE ENTRY
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Submission Target Modal */}
      {createSubmissionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-editorial-fade">
          <div className="border-[2.5px] border-black bg-[#FFFDF9] max-w-lg w-full p-6 space-y-4 shadow-[0_12px_32px_rgba(0,0,0,0.5)] max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b-[2px] border-black pb-3">
              <div>
                <span className="font-mono text-[10px] text-black font-bold uppercase">
                  09 : DISTRIBUTION : PIPELINE TARGET
                </span>
                <h3 className="font-arthouse font-black text-xl text-black uppercase">
                  Add Opportunity / Submission
                </h3>
              </div>
              <button
                onClick={() => setCreateSubmissionModal(false)}
                className="p-1 text-black/60 hover:text-black cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmission} className="space-y-4">
              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                  Festival / Grant / Target Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Rotterdam Bright Future, Sundance Feature Grant, IDFA DocLab"
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  className="w-full p-2.5 bg-white border-[2px] border-black font-fun text-sm text-black focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Opportunity Type
                  </label>
                  <select
                    value={subType}
                    onChange={(e) => setSubType(e.target.value as any)}
                    className="w-full p-2 bg-white border-[2px] border-black font-mono text-xs text-black focus:outline-none"
                  >
                    <option value="festival">Film Festival / Competition</option>
                    <option value="grant">Finishing / Patron Grant</option>
                    <option value="market">Co-Production Market</option>
                    <option value="distributor">Distributor / Buyer Pitch</option>
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Entry Fee (₹ INR)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0 if free"
                    value={subFee}
                    onChange={(e) => setSubFee(e.target.value)}
                    className="w-full p-2 bg-white border-[2px] border-black font-mono text-xs text-black focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Submission Deadline
                  </label>
                  <input
                    type="date"
                    value={subDeadline}
                    onChange={(e) => setSubDeadline(e.target.value)}
                    className="w-full p-2 bg-white border-[2px] border-black font-mono text-xs text-black focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                    Notification Date
                  </label>
                  <input
                    type="date"
                    value={subNotificationDate}
                    onChange={(e) => setSubNotificationDate(e.target.value)}
                    className="w-full p-2 bg-white border-[2px] border-black font-mono text-xs text-black focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                  Submission Portal Link (FilmFreeway / Event URL)
                </label>
                <input
                  type="url"
                  placeholder="https://filmfreeway.com/..."
                  value={subPlatformUrl}
                  onChange={(e) => setSubPlatformUrl(e.target.value)}
                  className="w-full p-2 bg-white border-[2px] border-black font-mono text-xs text-black focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                  Category / Eligibility Notes &amp; Tracking
                </label>
                <textarea
                  rows={3}
                  placeholder="e.g. Early-bird tier. Requires DCP and English subtitle track. Premier status required."
                  value={subNotes}
                  onChange={(e) => setSubNotes(e.target.value)}
                  className="w-full p-2.5 bg-white border-[2px] border-black font-fun text-xs text-black focus:outline-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3 border-t border-black/15">
                <button
                  type="button"
                  onClick={() => setCreateSubmissionModal(false)}
                  className="px-4 py-2 border border-black font-mono text-xs uppercase text-black hover:bg-black/5 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-editorial text-xs px-5 py-2 cursor-pointer"
                >
                  + SAVE SUBMISSION TARGET
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
