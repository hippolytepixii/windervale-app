import React, { useState, useEffect } from 'react';
import { OutcomeItem, ProjectMember } from '../../../types';
import { api } from '../../../services/api';
import { Award, Plus, Calendar, ExternalLink, Trash2, Maximize2, X, MapPin, Download, BookOpen, CheckCircle, Sparkles } from 'lucide-react';

interface ToolProps {
  projectId: string;
  members: ProjectMember[];
  userRole: 'owner' | 'member' | 'viewer';
  onEnterFocus: () => void;
  isFocusMode: boolean;
}

const OUTCOME_TYPES = ['ALL', 'award', 'press', 'sales', 'collaboration', 'continuation', 'creator_outcome', 'impact_note'];

export const OutcomeTool: React.FC<ToolProps> = ({
  projectId, members, userRole, onEnterFocus, isFocusMode
}) => {
  const [activeTab, setActiveTab] = useState<'outcomes' | 'evaluation'>('outcomes');
  const [outcomes, setOutcomes] = useState<OutcomeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeType, setActiveType] = useState('ALL');
  const [createModal, setCreateModal] = useState(false);

  // Form states
  const [title, setTitle] = useState('');
  const [outcomeType, setOutcomeType] = useState<string>('award');
  const [eventDate, setEventDate] = useState(new Date().toISOString().split('T')[0]);
  const [venueOrChannel, setVenueOrChannel] = useState('');
  const [impactNotes, setImpactNotes] = useState('');
  const [externalUrl, setExternalUrl] = useState('');

  // Project Evaluation states
  const [evaluation, setEvaluation] = useState({
    artistic_evaluation: '',
    technical_evaluation: '',
    financial_evaluation: '',
    lessons_learned: '',
    continuation_notes: '',
    archival_recommendations: '',
    evaluation_date: new Date().toISOString().split('T')[0]
  });
  const [savingEval, setSavingEval] = useState(false);
  const [evalSavedMsg, setEvalSavedMsg] = useState(false);

  useEffect(() => {
    loadOutcomes();
  }, [projectId]);

  const loadOutcomes = async () => {
    setLoading(true);
    try {
      const [outcomesData, evalData] = await Promise.all([
        api.getOutcomes(projectId),
        api.getEvaluation(projectId).catch(() => ({ evaluation: null }))
      ]);
      setOutcomes(outcomesData.outcomes || []);
      if (evalData?.evaluation) {
        setEvaluation({
          artistic_evaluation: evalData.evaluation.artistic_evaluation || '',
          technical_evaluation: evalData.evaluation.technical_evaluation || '',
          financial_evaluation: evalData.evaluation.financial_evaluation || '',
          lessons_learned: evalData.evaluation.lessons_learned || '',
          continuation_notes: evalData.evaluation.continuation_notes || '',
          archival_recommendations: evalData.evaluation.archival_recommendations || '',
          evaluation_date: evalData.evaluation.evaluation_date || new Date().toISOString().split('T')[0]
        });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveEvaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEval(true);
    try {
      await api.saveEvaluation(projectId, evaluation);
      setEvalSavedMsg(true);
      setTimeout(() => setEvalSavedMsg(false), 3000);
    } catch (err) {
      console.error(err);
      alert('Failed to save project evaluation');
    } finally {
      setSavingEval(false);
    }
  };

  const handleExportOutcomeDossier = () => {
    const lines = [
      `# WINDERVALE PROJECT OUTCOME & RETROSPECTIVE DOSSIER`,
      `**Project ID:** ${projectId}`,
      `**Date Exported:** ${new Date().toLocaleDateString()}`,
      `\n---\n`,
      `## 1. POST-PROJECT EVALUATION & RETROSPECTIVE`,
      `### Artistic & Creative Achievement`,
      evaluation.artistic_evaluation || 'None documented.',
      `\n### Technical Execution & Craft`,
      evaluation.technical_evaluation || 'None documented.',
      `\n### Financial & Budget Retrospective`,
      evaluation.financial_evaluation || 'None documented.',
      `\n### Key Lessons Learned`,
      evaluation.lessons_learned || 'None documented.',
      `\n### Continuation Strategy & Future Chapters`,
      evaluation.continuation_notes || 'None documented.',
      `\n### Archival Recommendations`,
      evaluation.archival_recommendations || 'None documented.',
      `\n---\n`,
      `## 2. RECORDED OUTCOMES, AWARDS & IMPACT (${outcomes.length})`,
      ...outcomes.map(o => `### [${o.outcome_type.toUpperCase()}] ${o.title}\n- **Date:** ${o.event_date}\n- **Venue/Channel:** ${o.venue_or_channel || 'N/A'}\n- **Notes:** ${o.impact_notes || 'N/A'}\n- **Link:** ${o.external_url || 'N/A'}\n`)
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `outcome_evaluation_${projectId}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !outcomeType || !eventDate) return;

    try {
      await api.createOutcome(projectId, {
        title,
        outcome_type: outcomeType as any,
        event_date: eventDate,
        venue_or_channel: venueOrChannel,
        impact_notes: impactNotes,
        external_url: externalUrl
      });
      setTitle('');
      setVenueOrChannel('');
      setImpactNotes('');
      setExternalUrl('');
      setCreateModal(false);
      loadOutcomes();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Remove outcome record?')) return;
    try {
      await api.deleteOutcome(projectId, id);
      loadOutcomes();
    } catch (err) {
      console.error(err);
    }
  };

  const filteredOutcomes = outcomes.filter(o => activeType === 'ALL' || o.outcome_type === activeType);

  return (
    <div className="space-y-6">
      {/* Tool Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-[2px] border-black pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-black font-bold">11 : OUTCOME</span>
            <span className="font-mono text-[10px] text-black/60 font-bold uppercase">POST-RELEASE INTELLIGENCE &amp; CONTINUATION</span>
          </div>
          <h2 className="font-display font-black text-2xl sm:text-3xl text-black mt-1">PROJECT OUTCOMES &amp; IMPACT</h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={handleExportOutcomeDossier}
            className="btn-editorial text-xs px-3 py-2 flex items-center gap-1.5 cursor-pointer bg-white text-black hover:bg-black hover:text-white"
            title="Download complete outcome & retrospective dossier"
          >
            <Download className="w-3.5 h-3.5" />
            <span>EXPORT DOSSIER</span>
          </button>

          {userRole !== 'viewer' && (
            <button
              onClick={() => setCreateModal(true)}
              className="btn-editorial text-xs px-4 py-2 flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ RECORD OUTCOME</span>
            </button>
          )}

          {!isFocusMode && (
            <button
              onClick={onEnterFocus}
              className="btn-editorial text-xs px-3 py-2 flex items-center gap-1.5 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>FOCUS</span>
            </button>
          )}
        </div>
      </div>

      {/* Primary Section Switcher */}
      <div className="flex flex-wrap items-center gap-2 border-b-[2px] border-black pb-2">
        <button
          onClick={() => setActiveTab('outcomes')}
          className={`px-3.5 py-1.5 font-mono text-xs uppercase font-bold border-[2px] border-black cursor-pointer transition-colors ${
            activeTab === 'outcomes'
              ? 'bg-black text-white shadow-[2px_2px_0px_#000]'
              : 'bg-[#fbf6f0] text-black hover:bg-white'
          }`}
        >
          RECORDED OUTCOMES &amp; IMPACT ({outcomes.length})
        </button>
        <button
          onClick={() => setActiveTab('evaluation')}
          className={`px-3.5 py-1.5 font-mono text-xs uppercase font-bold border-[2px] border-black cursor-pointer transition-colors ${
            activeTab === 'evaluation'
              ? 'bg-black text-white shadow-[2px_2px_0px_#000]'
              : 'bg-[#fbf6f0] text-black hover:bg-white'
          }`}
        >
          PROJECT EVALUATION &amp; RETROSPECTIVE
        </button>
      </div>

      {evalSavedMsg && (
        <div className="p-3 bg-[#2D7A4C]/10 border-[2px] border-[#2D7A4C] flex items-center gap-2 font-mono text-xs text-[#2D7A4C] font-bold">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>PROJECT EVALUATION DOSSIER UPDATED &amp; PRESERVED</span>
        </div>
      )}

      {/* TAB 1: OUTCOMES & IMPACT RECORDS */}
      {activeTab === 'outcomes' && (
        <div className="space-y-6">
          <p className="font-serif text-xs text-black/70 max-w-2xl">
            Post-release retrospective record: awards, critical press, sales milestones, follow-on collaborations, and creator trajectory.
          </p>

          {/* Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2 border-b-[2px] border-black pb-3">
            {OUTCOME_TYPES.map(t => (
              <button
                key={t}
                onClick={() => setActiveType(t)}
                className={`px-3 py-1 text-xs font-mono font-bold uppercase transition-all ${
                  activeType === t
                    ? 'bg-black text-white border-[2px] border-black'
                    : 'bg-[#fbf6f0] text-black border-[2px] border-black/30 hover:border-black'
                }`}
              >
                {t.replace('_', ' ')}
              </button>
            ))}
          </div>

          {/* Outcomes Grid */}
          {loading ? (
            <div className="py-12 text-center font-mono text-xs text-black/60 animate-pulse">
              FETCHING OUTCOME ARCHIVE...
            </div>
          ) : filteredOutcomes.length === 0 ? (
            <div className="border-[2.5px] border-dashed border-black/30 p-8 text-center space-y-3 bg-[#fbf6f0]">
              <Award className="w-8 h-8 text-black/40 mx-auto" />
              <p className="font-display font-black text-lg text-black">NO OUTCOMES RECORDED YET</p>
              <p className="font-serif text-xs text-black/60">
                Document what happened because this project existed: awards, press, collaborations, and subsequent career chapters.
              </p>
              {userRole !== 'viewer' && (
                <button
                  onClick={() => setCreateModal(true)}
                  className="btn-editorial mt-4 text-xs px-4 py-2 cursor-pointer"
                >
                  RECORD PROJECT OUTCOME ↗
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filteredOutcomes.map((o) => (
                <div
                  key={o.id}
                  className="p-5 bg-[#FFFDF9] border-[2.5px] border-black shadow-[3px_3px_0px_#000000] flex flex-col justify-between group hover:border-black transition-all"
                >
                  <div>
                    <div className="flex items-center justify-between border-b border-black/15 pb-2 mb-3 font-mono text-[10px] text-black/60">
                      <span className="font-mono text-[9px] uppercase px-2 py-0.5 border border-black bg-black text-white font-bold">
                        {o.outcome_type.replace('_', ' ')}
                      </span>
                      <span className="flex items-center gap-1 font-bold text-black/70">
                        <Calendar className="w-3 h-3 text-black" />
                        {o.event_date}
                      </span>
                    </div>

                    <h3 className="font-display font-black text-xl text-black leading-snug">
                      {o.title}
                    </h3>

                    {o.venue_or_channel && (
                      <p className="font-mono text-xs text-black/80 flex items-center gap-1.5 mt-2 font-bold">
                        <MapPin className="w-3.5 h-3.5 text-black" />
                        {o.venue_or_channel}
                      </p>
                    )}

                    {o.impact_notes && (
                      <p className="font-serif text-xs text-black/80 mt-3 leading-relaxed">
                        {o.impact_notes}
                      </p>
                    )}
                  </div>

                  <div className="mt-5 pt-3 border-t border-black/15 flex items-center justify-between font-mono text-[10px] text-black/60 font-bold">
                    {o.external_url ? (
                      <a
                        href={o.external_url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1 text-black hover:underline uppercase"
                      >
                        <span>EXTERNAL RECORD</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <span>INTERNAL ARCHIVE</span>
                    )}

                    {userRole !== 'viewer' && (
                      <button
                        onClick={() => handleDelete(o.id)}
                        className="hover:text-[#C84B31] opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        title="Remove outcome"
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

      {/* TAB 2: POST-PROJECT EVALUATION & RETROSPECTIVE */}
      {activeTab === 'evaluation' && (
        <div className="space-y-6">
          <div className="border-[2.5px] border-black bg-white p-5 shadow-[3px_3px_0px_#000]">
            <span className="font-mono text-[9px] uppercase font-bold text-black/60 block">
              INSTITUTIONAL MEMORY &amp; CREATIVE POST-MORTEM
            </span>
            <h3 className="font-display font-black text-xl text-black">
              Comprehensive Project Evaluation
            </h3>
            <p className="font-fun text-xs text-black/70 mt-0.5">
              Record honest reflections on what succeeded, what failed, technical insights, financial recoupment, and future continuation strategy.
            </p>
          </div>

          <form onSubmit={handleSaveEvaluation} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="p-5 bg-white border-[2px] border-black shadow-[2px_2px_0px_#000] space-y-2">
                <label className="block font-mono text-xs uppercase font-bold text-black">
                  01. Artistic &amp; Creative Objectives
                </label>
                <span className="font-fun text-[11px] text-black/60 block">
                  Did the finished work achieve its original vision and aesthetic intent?
                </span>
                <textarea
                  rows={4}
                  value={evaluation.artistic_evaluation}
                  onChange={(e) => setEvaluation({ ...evaluation, artistic_evaluation: e.target.value })}
                  placeholder="e.g. The film succeeded in capturing the textural grain of 16mm while preserving the claustrophobia of the narrative..."
                  className="w-full p-2.5 bg-[#fbf6f0] border-[2px] border-black font-fun text-xs text-black focus:outline-none"
                />
              </div>

              <div className="p-5 bg-white border-[2px] border-black shadow-[2px_2px_0px_#000] space-y-2">
                <label className="block font-mono text-xs uppercase font-bold text-black">
                  02. Technical Execution &amp; Production Craft
                </label>
                <span className="font-fun text-[11px] text-black/60 block">
                  Equipment performance, workflow bottlenecks, and technical breakthroughs.
                </span>
                <textarea
                  rows={4}
                  value={evaluation.technical_evaluation}
                  onChange={(e) => setEvaluation({ ...evaluation, technical_evaluation: e.target.value })}
                  placeholder="e.g. In-camera sound sync was flawless, though scanning latitude was narrower than anticipated..."
                  className="w-full p-2.5 bg-[#fbf6f0] border-[2px] border-black font-fun text-xs text-black focus:outline-none"
                />
              </div>

              <div className="p-5 bg-white border-[2px] border-black shadow-[2px_2px_0px_#000] space-y-2">
                <label className="block font-mono text-xs uppercase font-bold text-black">
                  03. Financial &amp; Recoupment Assessment
                </label>
                <span className="font-fun text-[11px] text-black/60 block">
                  Budget accuracy, unforeseen expenses, grant utilization, and recoupment timeline.
                </span>
                <textarea
                  rows={4}
                  value={evaluation.financial_evaluation}
                  onChange={(e) => setEvaluation({ ...evaluation, financial_evaluation: e.target.value })}
                  placeholder="e.g. Production stayed within 7% of estimate. Laboratory costs were offset by initial patron seed grant..."
                  className="w-full p-2.5 bg-[#fbf6f0] border-[2px] border-black font-fun text-xs text-black focus:outline-none"
                />
              </div>

              <div className="p-5 bg-white border-[2px] border-black shadow-[2px_2px_0px_#000] space-y-2">
                <label className="block font-mono text-xs uppercase font-bold text-black">
                  04. Key Lessons Learned
                </label>
                <span className="font-fun text-[11px] text-black/60 block">
                  What would you do differently on the next production?
                </span>
                <textarea
                  rows={4}
                  value={evaluation.lessons_learned}
                  onChange={(e) => setEvaluation({ ...evaluation, lessons_learned: e.target.value })}
                  placeholder="e.g. Lock locations earlier in pre-production; ensure rights clearances for archival audio before shoot dates..."
                  className="w-full p-2.5 bg-[#fbf6f0] border-[2px] border-black font-fun text-xs text-black focus:outline-none"
                />
              </div>

              <div className="p-5 bg-white border-[2px] border-black shadow-[2px_2px_0px_#000] space-y-2">
                <label className="block font-mono text-xs uppercase font-bold text-black">
                  05. Continuation Strategy &amp; Future Works
                </label>
                <span className="font-fun text-[11px] text-black/60 block">
                  Sequels, adaptations, spinoffs, or upcoming projects with this crew.
                </span>
                <textarea
                  rows={4}
                  value={evaluation.continuation_notes}
                  onChange={(e) => setEvaluation({ ...evaluation, continuation_notes: e.target.value })}
                  placeholder="e.g. The core team will collaborate on a feature adaptation tentatively titled Part II..."
                  className="w-full p-2.5 bg-[#fbf6f0] border-[2px] border-black font-fun text-xs text-black focus:outline-none"
                />
              </div>

              <div className="p-5 bg-white border-[2px] border-black shadow-[2px_2px_0px_#000] space-y-2">
                <label className="block font-mono text-xs uppercase font-bold text-black">
                  06. Archival Preservation Recommendations
                </label>
                <span className="font-fun text-[11px] text-black/60 block">
                  Master vaults, LTO tapes, museum deposit, and Windervale long-term archive notes.
                </span>
                <textarea
                  rows={4}
                  value={evaluation.archival_recommendations}
                  onChange={(e) => setEvaluation({ ...evaluation, archival_recommendations: e.target.value })}
                  placeholder="e.g. Master ProRes 4444 XQ and uncompressed audio stems deposited in Cold Storage Vault B..."
                  className="w-full p-2.5 bg-[#fbf6f0] border-[2px] border-black font-fun text-xs text-black focus:outline-none"
                />
              </div>
            </div>

            {userRole !== 'viewer' && (
              <div className="flex justify-end pt-3">
                <button
                  type="submit"
                  disabled={savingEval}
                  className="btn-editorial text-xs px-6 py-2.5 flex items-center gap-2 cursor-pointer font-bold"
                >
                  <span>{savingEval ? 'SAVING...' : 'SAVE PROJECT EVALUATION DOSSIER'}</span>
                  <span>&rarr;</span>
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      {/* Record Outcome Modal */}
      {createModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-[#FFFDF9] border-[2.5px] border-black p-6 shadow-[6px_6px_0px_#000000]">
            <div className="flex items-center justify-between border-b-[2px] border-black pb-3 mb-4">
              <h3 className="font-display font-black text-xl text-black">RECORD PROJECT OUTCOME</h3>
              <button onClick={() => setCreateModal(false)} className="text-black/60 hover:text-black">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block font-mono text-xs uppercase text-black/70 font-bold mb-1">Outcome Event / Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Best Experimental Short Award at Oberhausen"
                  className="w-full bg-[#fbf6f0] border-[2px] border-black px-3 py-2 text-sm text-black focus:outline-none font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-mono text-xs uppercase text-black/70 font-bold mb-1">Type</label>
                  <select
                    value={outcomeType}
                    onChange={(e) => setOutcomeType(e.target.value)}
                    className="w-full bg-[#fbf6f0] border-[2px] border-black px-2.5 py-2 font-mono text-xs text-black focus:outline-none"
                  >
                    <option value="award">AWARD / RECOGNITION</option>
                    <option value="press">PRESS &amp; REVIEWS</option>
                    <option value="sales">SALES &amp; BOX OFFICE</option>
                    <option value="collaboration">FOLLOW-ON COLLABORATION</option>
                    <option value="continuation">CONTINUATION / SEQUEL</option>
                    <option value="creator_outcome">CREATOR TRAJECTORY / FUNDING</option>
                    <option value="impact_note">IMPACT &amp; RETROSPECTIVE NOTE</option>
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-xs uppercase text-black/70 font-bold mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full bg-[#fbf6f0] border-[2px] border-black px-3 py-2 font-mono text-xs text-black focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-mono text-xs uppercase text-black/70 font-bold mb-1">Venue, Publication or Organisation</label>
                <input
                  type="text"
                  value={venueOrChannel}
                  onChange={(e) => setVenueOrChannel(e.target.value)}
                  placeholder="e.g. Oberhausen Film Festival / Sight &amp; Sound"
                  className="w-full bg-[#fbf6f0] border-[2px] border-black px-3 py-2 font-mono text-xs text-black focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-mono text-xs uppercase text-black/70 font-bold mb-1">Impact Notes &amp; Retrospective</label>
                <textarea
                  rows={2}
                  value={impactNotes}
                  onChange={(e) => setImpactNotes(e.target.value)}
                  placeholder="What was achieved? How did it affect creator careers, collaborations, or subsequent work?"
                  className="w-full bg-[#fbf6f0] border-[2px] border-black p-2.5 font-serif text-xs text-black focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-mono text-xs uppercase text-black/70 font-bold mb-1">Documentation Link / Review URL</label>
                <input
                  type="url"
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  placeholder="https://festival.org/awards/winner"
                  className="w-full bg-[#fbf6f0] border-[2px] border-black px-3 py-2 font-mono text-xs text-black focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between pt-4 border-t-[2px] border-black">
                <button
                  type="button"
                  onClick={() => setCreateModal(false)}
                  className="font-mono text-xs text-black/60 hover:text-black font-bold"
                >
                  CANCEL
                </button>
                <button type="submit" className="btn-editorial text-xs px-5 py-2">
                  ARCHIVE OUTCOME ↗
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
