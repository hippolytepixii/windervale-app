import React, { useState, useEffect, useRef } from 'react';
import { CaptureItem, ProjectMember } from '../../../types';
import { api } from '../../../services/api';
import { Bookmark, Pin, Plus, Trash2, Tag, Maximize2, X, ExternalLink, ArrowRight, CheckCircle2, FileText, CheckSquare, Layers, Clock, Search, Download } from 'lucide-react';

interface ToolProps {
  projectId: string;
  members: ProjectMember[];
  userRole: 'owner' | 'member' | 'viewer';
  onEnterFocus: () => void;
  isFocusMode: boolean;
}

const CAPTURE_TYPES = ['ALL', 'idea', 'thought', 'note', 'reference', 'link', 'fragment'];

export const CaptureTool: React.FC<ToolProps> = ({
  projectId, members, userRole, onEnterFocus, isFocusMode
}) => {
  const [captures, setCaptures] = useState<CaptureItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeType, setActiveType] = useState('ALL');
  const [createModal, setCreateModal] = useState(false);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState('custom');

  // Autosave scratchpad state
  const [quickNote, setQuickNote] = useState('');
  const [quickNoteId, setQuickNoteId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);
  const debounceTimerRef = useRef<any>(null);

  // Form states
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [captureType, setCaptureType] = useState<'idea' | 'thought' | 'note' | 'reference' | 'link' | 'fragment'>('thought');
  const [tagInput, setTagInput] = useState('');
  const [isPinned, setIsPinned] = useState(false);

  const CAPTURE_TEMPLATES: Record<string, { title: string; content: string; type: 'idea' | 'thought' | 'note' | 'reference' | 'fragment' }> = {
    brief: {
      title: 'Creative Brief & Concept Statement',
      content: `### 1. Central Thesis & Premise\nArticulate the core aesthetic premise or narrative argument.\n\n### 2. Tone & Atmosphere\nKey references, textures, acoustic quality, and visual motifs.\n\n### 3. Constraints & Specifications\nRuntime, aspect ratio, budget limits, delivery parameters.`,
      type: 'note'
    },
    breakdown: {
      title: 'Scene / Movement Breakdown',
      content: `### Location / Space:\nTime of day, acoustics, spatial layout.\n\n### Dramatic Stakes:\nWhat shifts between the opening frame and the resolution?\n\n### Action Beats:\n- Beat 1:\n- Beat 2:\n- Beat 3:`,
      type: 'fragment'
    },
    meeting: {
      title: 'Production Meeting Minutes',
      content: `### Attendees:\nProject Lead, Department Heads.\n\n### Decisions Locked:\n1. \n2. \n\n### Action Items:\n- [ ] Task 1 (Assignee: )\n- [ ] Task 2 (Assignee: )`,
      type: 'note'
    },
    research: {
      title: 'Field Research & Archival Reference',
      content: `### Source Citation / Origin:\nArchive, book, historical record, or interview subject.\n\n### Direct Excerpts / Observations:\n> "..."\n\n### Creative Application in Project:\nHow this informs screenplay, audio texture, or visual design.`,
      type: 'reference'
    }
  };

  const handleApplyTemplate = (key: string) => {
    setSelectedTemplate(key);
    if (CAPTURE_TEMPLATES[key]) {
      setTitle(CAPTURE_TEMPLATES[key].title);
      setContent(CAPTURE_TEMPLATES[key].content);
      setCaptureType(CAPTURE_TEMPLATES[key].type);
    }
  };

  const handleExportNotes = () => {
    if (captures.length === 0) return;
    let md = `# WINDERVALE PROJECT NOTES & RESEARCH ARCHIVE\n`;
    md += `Project ID: ${projectId}\n`;
    md += `Generated: ${new Date().toISOString()}\n`;
    md += `Total Notes: ${captures.length}\n\n`;
    md += `------------------------------------------------------------\n\n`;
    captures.forEach((c, idx) => {
      md += `## ${idx + 1}. ${c.title} [${c.capture_type.toUpperCase()}]\n`;
      if (c.author_name) md += `*Author: ${c.author_name} | Date: ${new Date(c.created_at).toLocaleDateString()}*\n\n`;
      md += `${c.content}\n\n`;
      if (c.tags && c.tags.length > 0) md += `Tags: ${c.tags.map(t => `#${t}`).join(', ')}\n\n`;
      if (c.converted_to) md += `*Converted to: ${c.converted_to}*\n\n`;
      md += `------------------------------------------------------------\n\n`;
    });
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `project_notes_${projectId}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    loadCaptures();
  }, [projectId]);

  const loadCaptures = async () => {
    setLoading(true);
    try {
      const data = await api.getCaptures(projectId);
      setCaptures(data.captures || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickNoteChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setQuickNote(val);
    if (!val.trim()) return;

    setSaveStatus('saving');
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);

    debounceTimerRef.current = setTimeout(async () => {
      try {
        if (!quickNoteId) {
          const res = await api.createCapture(projectId, {
            title: val.slice(0, 30) + '...',
            content: val,
            capture_type: 'fragment',
            is_pinned: 0
          });
          if (res.capture?.id) {
            setQuickNoteId(res.capture.id);
          }
        } else {
          await api.updateCapture(projectId, quickNoteId, {
            content: val,
            title: val.slice(0, 30) + '...'
          });
        }
        setSaveStatus('saved');
        setLastSavedTime(new Date().toLocaleTimeString());
        loadCaptures();
      } catch (err) {
        console.error('Autosave failed:', err);
        setSaveStatus('idle');
      }
    }, 750);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;

    const tags = tagInput.split(',').map(t => t.trim().toLowerCase()).filter(Boolean);

    try {
      await api.createCapture(projectId, {
        title: title || 'Untitled Fragment',
        content,
        capture_type: captureType,
        tags,
        is_pinned: isPinned ? 1 : 0
      });
      setTitle('');
      setContent('');
      setTagInput('');
      setIsPinned(false);
      setCreateModal(false);
      loadCaptures();
    } catch (err) {
      console.error(err);
    }
  };

  const handleConvert = async (captureId: string, targetType: 'task' | 'asset' | 'milestone' | 'note') => {
    setConvertingId(captureId);
    try {
      await api.convertCapture(projectId, captureId, { target_type: targetType });
      loadCaptures();
    } catch (err) {
      console.error(err);
      alert('Failed to convert creative fragment');
    } finally {
      setConvertingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Remove this creative fragment?')) return;
    try {
      await api.deleteCapture(projectId, id);
      loadCaptures();
    } catch (err) {
      console.error(err);
    }
  };

  const filteredCaptures = captures.filter((c) => {
    const matchesType = activeType === 'ALL' || c.capture_type === activeType;
    if (!matchesType) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (c.title || '').toLowerCase().includes(q) ||
      (c.content || '').toLowerCase().includes(q) ||
      (c.tags || []).some((t: string) => t.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6">
      {/* Tool Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-[2px] border-black pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-black font-bold">04 : CAPTURE</span>
            <span className="font-mono text-[10px] text-black/60 font-bold uppercase">FRAGMENTS, NOTES &amp; REFERENCES</span>
          </div>
          <h2 className="font-display font-black text-2xl sm:text-3xl text-black mt-1">NOTES, THOUGHTS &amp; FRAGMENTS</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleExportNotes}
            disabled={captures.length === 0}
            className="py-2 px-3 bg-white hover:bg-[#f3eae4] border-[2px] border-black font-mono text-xs uppercase font-bold text-black flex items-center gap-1.5 cursor-pointer shadow-[2px_2px_0px_#000] disabled:opacity-40"
            title="Download all notes as structured markdown file"
          >
            <Download className="w-3.5 h-3.5 text-black" />
            <span>EXPORT NOTES</span>
          </button>

          {userRole !== 'viewer' && (
            <button
              onClick={() => setCreateModal(true)}
              className="btn-editorial text-xs px-4 py-2 flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ RECORD FRAGMENT</span>
            </button>
          )}

          {!isFocusMode && (
            <button
              onClick={onEnterFocus}
              className="btn-editorial text-xs px-3 py-2 flex items-center gap-1.5 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>ENTER FOCUS ⤢</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Autosave Scratchpad Banner */}
      <div className="border-[2px] border-black bg-[#FFFDF9] p-4 shadow-[2px_2px_0px_#000] space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[9px] uppercase tracking-widest text-black font-black">
              AUTOSAVING SCRATCHPAD
            </span>
            <span className="font-mono text-[10px] text-black/50">
              (Live debounced persistence)
            </span>
          </div>
          <div className="flex items-center gap-1.5 font-mono text-[10px]">
            {saveStatus === 'saving' ? (
              <span className="text-[#C84B31] animate-pulse font-bold">Saving...</span>
            ) : saveStatus === 'saved' ? (
              <span className="text-[#2D7A4C] font-bold flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Saved {lastSavedTime ? `at ${lastSavedTime}` : ''}
              </span>
            ) : (
              <span className="text-black/40">Ready</span>
            )}
          </div>
        </div>
        <textarea
          rows={2}
          value={quickNote}
          onChange={handleQuickNoteChange}
          placeholder="Capture an immediate idea, fleeting dialogue, reference or note... (autosaves as you type)"
          className="w-full bg-white border border-black p-2.5 font-fun text-xs text-black focus:outline-none resize-none"
        />
      </div>

      {/* Type Filters & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-[2px] border-black pb-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {CAPTURE_TYPES.map(t => (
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

        <div className="relative min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-black/50 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search notes, fragments, tags..."
            className="w-full pl-8 pr-3 py-1 bg-white border border-black font-fun text-xs text-black focus:outline-none"
          />
        </div>
      </div>

      {/* Grid of Creative Notebook Entries */}
      {loading ? (
        <div className="py-12 text-center font-mono text-xs text-black/60 animate-pulse">
          FETCHING SCRATCHPAD...
        </div>
      ) : filteredCaptures.length === 0 ? (
        <div className="border-[2.5px] border-dashed border-black/30 p-8 text-center space-y-3 bg-[#fbf6f0]">
          <Bookmark className="w-8 h-8 text-black/40 mx-auto" />
          <p className="font-fun text-sm text-black/70">
            No fragments or notes recorded under {activeType === 'ALL' ? 'this project' : activeType}.
          </p>
          {userRole !== 'viewer' && (
            <button
              onClick={() => setCreateModal(true)}
              className="btn-editorial mt-2 text-xs px-4 py-2 cursor-pointer"
            >
              + RECORD FIRST FRAGMENT ↗
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-start">
          {filteredCaptures.map((c) => {
            const isConverted = !!c.converted_to;

            return (
              <div
                key={c.id}
                className={`p-5 bg-[#FFFDF9] border-[2.5px] border-black transition-all relative flex flex-col justify-between group shadow-[3px_3px_0px_#000000] ${
                  c.is_pinned ? 'border-l-[6px] border-l-black' : ''
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 border-b border-black/15 pb-2 mb-3">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-black font-bold">
                      [{c.capture_type}]
                    </span>
                    {c.is_pinned === 1 && (
                      <span className="flex items-center gap-1 font-mono text-[9px] text-black font-bold">
                        <Pin className="w-2.5 h-2.5 fill-current" />
                        PINNED
                      </span>
                    )}
                  </div>

                  <h4 className="font-arthouse font-bold text-base text-black leading-snug">
                    {c.title}
                  </h4>

                  <p className={`mt-3 leading-relaxed ${
                    c.capture_type === 'fragment'
                      ? 'font-fun italic text-sm text-black/90 pl-3 border-l-2 border-black'
                      : c.capture_type === 'reference'
                      ? 'font-mono text-xs text-black/90'
                      : 'font-fun text-xs text-black/85'
                  }`}>
                    {c.content}
                  </p>

                  {c.tags && c.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-4 pt-3 border-t border-black/10">
                      {c.tags.map((tag: string) => (
                        <span key={tag} className="font-mono text-[9px] text-black bg-[#fbf6f0] px-1.5 py-0.5 border border-black/30 font-bold">
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Conversion Status Badge */}
                  {isConverted && (
                    <div className="mt-3 p-1.5 bg-[#2D7A4C]/10 border border-[#2D7A4C] flex items-center gap-1.5 font-mono text-[10px] text-[#2D7A4C] font-bold uppercase">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>CONVERTED TO {c.converted_to}</span>
                    </div>
                  )}
                </div>

                {/* Conversion & Action Toolbar */}
                <div className="mt-4 pt-3 border-t border-black/15 space-y-2">
                  {userRole !== 'viewer' && !isConverted && (
                    <div className="pt-1 flex items-center justify-between border-b border-black/10 pb-2">
                      <span className="font-mono text-[9px] text-black/50 font-bold uppercase">CONVERT TO:</span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleConvert(c.id, 'task')}
                          disabled={convertingId === c.id}
                          className="px-1.5 py-0.5 border border-black font-mono text-[9px] uppercase hover:bg-black hover:text-white transition-colors cursor-pointer"
                          title="Convert to 04 BUILD task"
                        >
                          Task
                        </button>
                        <button
                          onClick={() => handleConvert(c.id, 'asset')}
                          disabled={convertingId === c.id}
                          className="px-1.5 py-0.5 border border-black font-mono text-[9px] uppercase hover:bg-black hover:text-white transition-colors cursor-pointer"
                          title="Convert to 05 STUDIO asset"
                        >
                          Asset
                        </button>
                        <button
                          onClick={() => handleConvert(c.id, 'milestone')}
                          disabled={convertingId === c.id}
                          className="px-1.5 py-0.5 border border-black font-mono text-[9px] uppercase hover:bg-black hover:text-white transition-colors cursor-pointer"
                          title="Convert to 07 MILESTONE"
                        >
                          Milestone
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between font-mono text-[9px] text-black/60">
                    <span>RECORDED BY {c.author_name?.toUpperCase() || 'CREATOR'}</span>
                    {userRole !== 'viewer' && (
                      <button
                        onClick={() => handleDelete(c.id)}
                        className="opacity-0 group-hover:opacity-100 hover:text-[#C84B31] transition-opacity cursor-pointer p-1"
                        title="Remove note"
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

      {/* Record Fragment Modal */}
      {createModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-editorial-fade">
          <div className="w-full max-w-lg bg-[#FFFDF9] border-[2.5px] border-black p-6 shadow-[0_12px_32px_rgba(0,0,0,0.5)]">
            <div className="flex items-center justify-between border-b-[2px] border-black pb-3 mb-4">
              <div>
                <span className="font-mono text-[10px] text-black font-bold uppercase">04 : CAPTURE</span>
                <h3 className="font-arthouse font-black text-xl text-black uppercase">RECORD SCRATCHPAD FRAGMENT</h3>
              </div>
              <button onClick={() => setCreateModal(false)} className="text-black/60 hover:text-black cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">
                  Load Structured Template Preset (Optional)
                </label>
                <select
                  value={selectedTemplate}
                  onChange={(e) => handleApplyTemplate(e.target.value)}
                  className="w-full bg-white border-[2px] border-black p-2 font-fun text-xs text-black focus:outline-none"
                >
                  <option value="custom">-- Custom Blank Note --</option>
                  <option value="brief">Creative Brief &amp; Concept Statement</option>
                  <option value="breakdown">Scene / Movement Breakdown</option>
                  <option value="meeting">Production Meeting Minutes &amp; Actions</option>
                  <option value="research">Field Research &amp; Archival Excerpt</option>
                </select>
              </div>

              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">Snippet Title / Catchphrase</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Desert wind acoustic frequency note"
                  className="w-full bg-white border-[2px] border-black p-2.5 font-fun text-sm text-black focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-mono text-xs uppercase font-bold text-black mb-1">Fragment Type</label>
                  <select
                    value={captureType}
                    onChange={(e) => setCaptureType(e.target.value as any)}
                    className="w-full bg-white border-[2px] border-black p-2 font-mono text-xs text-black focus:outline-none"
                  >
                    <option value="thought">THOUGHT</option>
                    <option value="idea">IDEA</option>
                    <option value="fragment">DIALOGUE / TEXT FRAGMENT</option>
                    <option value="reference">REFERENCE</option>
                    <option value="link">EXTERNAL LINK</option>
                    <option value="note">STUDIO NOTE</option>
                  </select>
                </div>

                <div className="flex items-center pt-6">
                  <label className="flex items-center gap-2 cursor-pointer font-mono text-xs text-black font-bold">
                    <input
                      type="checkbox"
                      checked={isPinned}
                      onChange={(e) => setIsPinned(e.target.checked)}
                      className="accent-black"
                    />
                    <span>PIN TO TOP</span>
                  </label>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-mono text-xs uppercase font-bold text-black">Content / Observation *</label>
                  <div className="flex items-center gap-1 font-mono text-[9px]">
                    <button
                      type="button"
                      onClick={() => setContent(content + '\n### Heading\n')}
                      className="px-1.5 py-0.5 bg-[#fbf6f0] border border-black/40 hover:border-black font-bold"
                    >
                      # H3
                    </button>
                    <button
                      type="button"
                      onClick={() => setContent(content + ' **bold text** ')}
                      className="px-1.5 py-0.5 bg-[#fbf6f0] border border-black/40 hover:border-black font-bold"
                    >
                      B
                    </button>
                    <button
                      type="button"
                      onClick={() => setContent(content + '\n- Item 1\n- Item 2\n')}
                      className="px-1.5 py-0.5 bg-[#fbf6f0] border border-black/40 hover:border-black"
                    >
                      List
                    </button>
                    <button
                      type="button"
                      onClick={() => setContent(content + '\n- [ ] Task checkbox\n')}
                      className="px-1.5 py-0.5 bg-[#fbf6f0] border border-black/40 hover:border-black"
                    >
                      Checklist
                    </button>
                    <button
                      type="button"
                      onClick={() => setContent(content + '\n> "Quoted reference"\n')}
                      className="px-1.5 py-0.5 bg-[#fbf6f0] border border-black/40 hover:border-black"
                    >
                      Quote
                    </button>
                  </div>
                </div>
                <textarea
                  required
                  rows={5}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Write the raw observation, line of dialogue, acoustic texture, or creative reference..."
                  className="w-full bg-white border-[2px] border-black p-3 font-fun text-sm text-black focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-mono text-xs uppercase font-bold text-black mb-1">Tags (Comma separated)</label>
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  placeholder="celluloid, audio, rajasthan, dialog"
                  className="w-full bg-white border-[2px] border-black p-2 font-mono text-xs text-black focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-black/15">
                <button
                  type="button"
                  onClick={() => setCreateModal(false)}
                  className="font-mono text-xs text-black/60 hover:text-black uppercase cursor-pointer"
                >
                  CANCEL
                </button>
                <button type="submit" className="btn-editorial text-xs px-5 py-2 cursor-pointer">
                  RECORD NOTE ↗
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
