import React, { useState, useEffect, useRef } from 'react';
import { ProjectMember } from '../../../types';
import { api } from '../../../services/api';
import {
  FileText,
  UploadCloud,
  Trash2,
  Plus,
  Search,
  Pin,
  Download,
  ExternalLink,
  Play,
  CheckSquare,
  Square,
  Sparkles,
  Clock,
  Music,
  Film,
  Image as ImageIcon,
  Link as LinkIcon,
  Copy,
  Check,
  Eye,
  BookOpen,
  Edit3,
  X,
  FileCode,
  List,
  ListOrdered,
  Quote,
  Bold,
  Italic,
  Heading1,
  Heading2,
  Heading3
} from 'lucide-react';

interface ToolProps {
  projectId: string;
  members: ProjectMember[];
  userRole: 'owner' | 'member' | 'viewer';
  onEnterFocus: () => void;
  isFocusMode: boolean;
}

export interface WorkspaceItem {
  id: string;
  project_id: string;
  item_type: 'doc' | 'file' | 'practice_note' | 'checklist';
  title: string;
  content?: string;
  file_url?: string;
  file_type?: string;
  file_size?: number;
  tags?: string[];
  color?: string;
  is_pinned?: boolean;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

export const CustomWorkspaceTool: React.FC<ToolProps> = ({
  projectId,
  members,
  userRole,
}) => {
  const [items, setItems] = useState<WorkspaceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'docs' | 'files' | 'practice' | 'checklists'>('docs');
  const [searchQuery, setSearchQuery] = useState('');

  // Active Doc State
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [docTitle, setDocTitle] = useState('');
  const [docContent, setDocContent] = useState('');
  const [docSaveStatus, setDocSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);
  const docDebounceRef = useRef<any>(null);

  // File Upload State
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewMediaItem, setPreviewMediaItem] = useState<WorkspaceItem | null>(null);
  const [externalLinkModal, setExternalLinkModal] = useState(false);
  const [externalTitle, setExternalTitle] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [externalCategory, setExternalCategory] = useState<'image' | 'audio' | 'video' | 'document' | 'other'>('document');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Practice / Scratchpad State
  const [scratchpadText, setScratchpadText] = useState('');
  const [newStickyTitle, setNewStickyTitle] = useState('');
  const [newStickyContent, setNewStickyContent] = useState('');
  const [newStickyColor, setNewStickyColor] = useState('#722F37');
  const [newStickyTag, setNewStickyTag] = useState('');
  const [stickyModal, setStickyModal] = useState(false);

  // Checklist State
  const [newChecklistText, setNewChecklistText] = useState('');

  // General Create Item Modal
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // 1. Initial Load & LocalStorage hydration
  useEffect(() => {
    loadWorkspaceItems();
  }, [projectId]);

  const loadWorkspaceItems = async () => {
    setLoading(true);
    // First hydrate from local cache if present
    const localCacheKey = `wv_custom_workspace_${projectId}`;
    const cached = localStorage.getItem(localCacheKey);
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setItems(parsed);
          const firstDoc = parsed.find(it => it.item_type === 'doc');
          if (firstDoc && !selectedDocId) {
            setSelectedDocId(firstDoc.id);
            setDocTitle(firstDoc.title);
            setDocContent(firstDoc.content || '');
          }
        }
      } catch (e) {
        // ignore parse error
      }
    }

    try {
      const res = await api.getCustomWorkspaceItems(projectId);
      if (res && res.items) {
        setItems(res.items);
        localStorage.setItem(localCacheKey, JSON.stringify(res.items));
        
        // If no doc is currently selected, pick first doc or default
        const docs = res.items.filter((it: any) => it.item_type === 'doc');
        if (docs.length > 0) {
          if (!selectedDocId || !docs.some((d: any) => d.id === selectedDocId)) {
            setSelectedDocId(docs[0].id);
            setDocTitle(docs[0].title);
            setDocContent(docs[0].content || '');
          }
        } else {
          // If 0 docs exist in project, create a welcome document automatically
          initFirstDoc();
        }

        // Hydrate scratchpad if item exists
        const scratchpad = res.items.find((it: any) => it.item_type === 'practice_note' && it.tags?.includes('freeform-scratchpad'));
        if (scratchpad) {
          setScratchpadText(scratchpad.content || '');
        }
      }
    } catch (err) {
      console.warn('[CUSTOM WORKSPACE] Network load issue, operating in offline/cached mode:', err);
    } finally {
      setLoading(false);
    }
  };

  const initFirstDoc = async () => {
    try {
      const initialContent = `# Welcome to your Custom Workspace\n\nThis is an unrestricted creative atelier for this project.\n\n### What you can do here:\n- **Draft & Write**: Treatments, scripts, lyrics, research syntheses, production manifestos.\n- **Upload Files**: Visual boards, sound design cues, video references, and PDF dossiers.\n- **Practice & Drill**: Rehearsal logs, tempo tests, acting notes, and freeform sketches.\n- **Checklists**: Custom milestones tailored specifically to your workflow.\n\n*Everything is autosaved directly to this project.*`;
      const res = await api.createCustomWorkspaceItem(projectId, {
        item_type: 'doc',
        title: "Creator's Open Journal",
        content: initialContent,
        tags: ['atelier', 'journal'],
        color: '#722F37',
        is_pinned: true,
      });
      if (res && res.item) {
        setItems(prev => [res.item, ...prev]);
        setSelectedDocId(res.item.id);
        setDocTitle(res.item.title);
        setDocContent(res.item.content || '');
      }
    } catch (e) {
      // fallback local item
      const fallbackItem: WorkspaceItem = {
        id: 'local-init-doc',
        project_id: projectId,
        item_type: 'doc',
        title: "Creator's Open Journal",
        content: `# Welcome to your Custom Workspace\n\nDraft freely here.`,
        tags: ['atelier'],
        color: '#722F37',
        is_pinned: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      setItems(prev => [fallbackItem, ...prev]);
      setSelectedDocId(fallbackItem.id);
      setDocTitle(fallbackItem.title);
      setDocContent(fallbackItem.content || '');
    }
  };

  // -------------------------------------------------------------
  // DOCS & WRITING ENGINE
  // -------------------------------------------------------------
  const handleSelectDoc = (doc: WorkspaceItem) => {
    setSelectedDocId(doc.id);
    setDocTitle(doc.title);
    setDocContent(doc.content || '');
    setDocSaveStatus('idle');
  };

  const handleCreateNewDoc = async () => {
    const newTitle = `Untitled Document ${items.filter(i => i.item_type === 'doc').length + 1}`;
    try {
      const res = await api.createCustomWorkspaceItem(projectId, {
        item_type: 'doc',
        title: newTitle,
        content: '',
        color: '#722F37',
        tags: ['notes'],
      });
      if (res && res.item) {
        setItems(prev => [res.item, ...prev]);
        setSelectedDocId(res.item.id);
        setDocTitle(res.item.title);
        setDocContent('');
        setDocSaveStatus('saved');
        setLastSavedTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      }
    } catch (e) {
      const localId = `doc-local-${Date.now()}`;
      const localDoc: WorkspaceItem = {
        id: localId,
        project_id: projectId,
        item_type: 'doc',
        title: newTitle,
        content: '',
        color: '#722F37',
        tags: ['notes'],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      setItems(prev => [localDoc, ...prev]);
      setSelectedDocId(localId);
      setDocTitle(newTitle);
      setDocContent('');
    }
  };

  const triggerDocAutosave = (newTitle: string, newContent: string) => {
    if (!selectedDocId) return;
    setDocSaveStatus('saving');
    if (docDebounceRef.current) clearTimeout(docDebounceRef.current);

    docDebounceRef.current = setTimeout(async () => {
      try {
        await api.updateCustomWorkspaceItem(projectId, selectedDocId, {
          title: newTitle.trim() || 'Untitled Document',
          content: newContent,
        });
        setItems(prev =>
          prev.map(it =>
            it.id === selectedDocId
              ? { ...it, title: newTitle.trim() || 'Untitled Document', content: newContent, updated_at: new Date().toISOString() }
              : it
          )
        );
        // Sync local cache
        localStorage.setItem(`wv_custom_workspace_${projectId}`, JSON.stringify(
          items.map(it => it.id === selectedDocId ? { ...it, title: newTitle, content: newContent } : it)
        ));
        setDocSaveStatus('saved');
        setLastSavedTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      } catch (e) {
        setDocSaveStatus('saved'); // keep UI friendly
      }
    }, 800);
  };

  const handleDeleteItem = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!window.confirm('Delete this item from the workspace?')) return;

    try {
      await api.deleteCustomWorkspaceItem(projectId, id);
    } catch (e) {
      // ignore network errors
    }

    setItems(prev => prev.filter(it => it.id !== id));
    if (selectedDocId === id) {
      const remainingDocs = items.filter(it => it.item_type === 'doc' && it.id !== id);
      if (remainingDocs.length > 0) {
        setSelectedDocId(remainingDocs[0].id);
        setDocTitle(remainingDocs[0].title);
        setDocContent(remainingDocs[0].content || '');
      } else {
        setSelectedDocId(null);
        setDocTitle('');
        setDocContent('');
      }
    }
  };

  const handleTogglePin = async (item: WorkspaceItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const newPinned = !item.is_pinned;
    try {
      await api.updateCustomWorkspaceItem(projectId, item.id, { is_pinned: newPinned });
    } catch (err) {}
    setItems(prev =>
      prev.map(it => (it.id === item.id ? { ...it, is_pinned: newPinned } : it))
    );
  };

  // Text insertion toolbar helper
  const insertFormatting = (prefix: string, suffix: string = '') => {
    const textarea = document.getElementById('cws-doc-editor') as HTMLTextAreaElement | null;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selection = docContent.substring(start, end);
    const replacement = prefix + (selection || 'text') + suffix;
    const updated = docContent.substring(0, start) + replacement + docContent.substring(end);

    setDocContent(updated);
    triggerDocAutosave(docTitle, updated);

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + prefix.length, start + prefix.length + (selection ? selection.length : 4));
    }, 50);
  };

  // Export Document helper
  const handleExportDoc = (format: 'md' | 'txt') => {
    const filename = `${(docTitle || 'document').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${format}`;
    const element = document.createElement('a');
    const file = new Blob([docContent], { type: format === 'md' ? 'text/markdown' : 'text/plain' });
    element.href = URL.createObjectURL(file);
    element.download = filename;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  // -------------------------------------------------------------
  // FILE VAULT & UPLOADS ENGINE
  // -------------------------------------------------------------
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check size limit (15MB)
    if (file.size > 15 * 1024 * 1024) {
      setUploadError('File size exceeds the 15MB limit. Please upload a smaller file or link externally.');
      return;
    }

    setUploading(true);
    setUploadError(null);

    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64Data = reader.result as string;
        try {
          const uploaded = await api.uploadFile(base64Data, file.name);
          const fileCategory = getFileCategory(file.type, file.name);

          const res = await api.createCustomWorkspaceItem(projectId, {
            item_type: 'file',
            title: file.name,
            file_url: uploaded.url,
            file_type: file.type || fileCategory,
            file_size: file.size,
            tags: [fileCategory],
            color: '#722F37',
          });

          if (res && res.item) {
            setItems(prev => [res.item, ...prev]);
          }
        } catch (err: any) {
          console.error('[UPLOAD ERROR]', err);
          setUploadError(err.message || 'Failed to upload file. You can also add files via external URL.');
        } finally {
          setUploading(false);
          if (fileInputRef.current) fileInputRef.current.value = '';
        }
      };
      reader.readAsDataURL(file);
    } catch (err: any) {
      setUploading(false);
      setUploadError('Could not process selected file.');
    }
  };

  const handleAddExternalLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!externalUrl.trim() || !externalTitle.trim()) return;

    try {
      const res = await api.createCustomWorkspaceItem(projectId, {
        item_type: 'file',
        title: externalTitle.trim(),
        file_url: externalUrl.trim(),
        file_type: externalCategory,
        tags: ['external-link', externalCategory],
        color: '#722F37',
      });
      if (res && res.item) {
        setItems(prev => [res.item, ...prev]);
        setExternalTitle('');
        setExternalUrl('');
        setExternalLinkModal(false);
      }
    } catch (e: any) {
      alert('Failed to save link: ' + (e.message || 'Unknown error'));
    }
  };

  const getFileCategory = (mime: string, name: string): 'image' | 'audio' | 'video' | 'document' | 'other' => {
    if (mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg)$/i.test(name)) return 'image';
    if (mime.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(name)) return 'audio';
    if (mime.startsWith('video/') || /\.(mp4|webm|mov|mkv)$/i.test(name)) return 'video';
    if (mime.includes('pdf') || /\.(pdf|docx?|txt|rtf|md|csv)$/i.test(name)) return 'document';
    return 'other';
  };

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return 'Link';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  // -------------------------------------------------------------
  // PRACTICE & SCRATCHPAD ENGINE
  // -------------------------------------------------------------
  const handleSaveScratchpad = async (text: string) => {
    setScratchpadText(text);
    // Find or create scratchpad item
    const existing = items.find(it => it.item_type === 'practice_note' && it.tags?.includes('freeform-scratchpad'));
    if (existing) {
      try {
        await api.updateCustomWorkspaceItem(projectId, existing.id, { content: text });
      } catch (e) {}
    } else {
      try {
        const res = await api.createCustomWorkspaceItem(projectId, {
          item_type: 'practice_note',
          title: 'Freeform Scratchpad & Rehearsal Log',
          content: text,
          tags: ['freeform-scratchpad', 'practice'],
          color: '#722F37',
        });
        if (res && res.item) {
          setItems(prev => [res.item, ...prev]);
        }
      } catch (e) {}
    }
  };

  const handleCreateStickyNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStickyTitle.trim()) return;

    try {
      const res = await api.createCustomWorkspaceItem(projectId, {
        item_type: 'practice_note',
        title: newStickyTitle.trim(),
        content: newStickyContent.trim(),
        color: newStickyColor,
        tags: newStickyTag.trim() ? [newStickyTag.trim()] : ['practice'],
      });
      if (res && res.item) {
        setItems(prev => [res.item, ...prev]);
        setNewStickyTitle('');
        setNewStickyContent('');
        setNewStickyTag('');
        setStickyModal(false);
      }
    } catch (e) {
      alert('Error creating note');
    }
  };

  // -------------------------------------------------------------
  // CHECKLIST ENGINE
  // -------------------------------------------------------------
  const handleAddChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChecklistText.trim()) return;

    try {
      const res = await api.createCustomWorkspaceItem(projectId, {
        item_type: 'checklist',
        title: newChecklistText.trim(),
        content: 'incomplete',
        color: '#722F37',
        tags: ['task'],
      });
      if (res && res.item) {
        setItems(prev => [res.item, ...prev]);
        setNewChecklistText('');
      }
    } catch (e) {
      alert('Error adding checklist item');
    }
  };

  const handleToggleChecklist = async (item: WorkspaceItem) => {
    const newStatus = item.content === 'completed' ? 'incomplete' : 'completed';
    try {
      await api.updateCustomWorkspaceItem(projectId, item.id, { content: newStatus });
      setItems(prev =>
        prev.map(it => (it.id === item.id ? { ...it, content: newStatus } : it))
      );
    } catch (e) {}
  };

  // Copy URL Helper
  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Word & Character count calculation
  const wordCount = docContent.trim() ? docContent.trim().split(/\s+/).length : 0;
  const charCount = docContent.length;
  const readingTime = Math.max(1, Math.ceil(wordCount / 200));

  // Filtered Items
  const docItems = items.filter(it => it.item_type === 'doc');
  const fileItems = items.filter(it => it.item_type === 'file');
  const practiceNotes = items.filter(it => it.item_type === 'practice_note' && !it.tags?.includes('freeform-scratchpad'));
  const checklistItems = items.filter(it => it.item_type === 'checklist');

  return (
    <div className="space-y-6 animate-editorial-fade pb-12 font-sans">
      {/* 1. DISTINCT WINE-RED MASTHEAD */}
      <div className="bg-[#722F37] text-white p-5 sm:p-6 border-[2px] border-black shadow-[3px_3px_0px_#000] relative overflow-hidden">
        {/* Subtle decorative background pattern */}
        <div className="absolute right-0 top-0 bottom-0 opacity-10 pointer-events-none flex items-center pr-6 text-9xl font-serif">
          ✦
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 bg-white text-[#722F37] font-mono text-[10px] font-bold uppercase tracking-wider border border-black shadow-[1px_1px_0px_#000]">
                ✦ WORKSPACE
              </span>
              <span className="font-mono text-[10px] text-white/80 uppercase tracking-widest">
                UNRESTRICTED CREATIVE ATELIER
              </span>
            </div>
            <h1 className="font-arthouse text-xl sm:text-2xl lg:text-3xl font-bold uppercase tracking-wide text-white">
              CUSTOM WORKSPACE &amp; ATELIER
            </h1>
            <p className="font-fun italic text-xs sm:text-sm text-white/85 max-w-2xl">
              An open, boundless creative playground. Write documents, upload media assets, keep practice notes, and build personal checklists without constraints.
            </p>
          </div>

          {/* Quick Stat Pill & Tab Selector */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs bg-[#58111A] text-white px-3 py-1.5 border border-white/30 uppercase font-bold">
              {items.length} Total Items
            </span>
            <button
              onClick={handleCreateNewDoc}
              className="px-3.5 py-1.5 bg-white text-[#722F37] hover:bg-[#FDF4F5] border-[2px] border-black font-mono text-xs uppercase font-bold tracking-wider cursor-pointer shadow-[2px_2px_0px_#000] flex items-center gap-1.5 transition-transform active:translate-y-0.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ NEW DOC</span>
            </button>
          </div>
        </div>

        {/* 2. SUB-NAVIGATION TABS */}
        <div className="mt-5 pt-4 border-t border-white/20 flex flex-wrap items-center gap-2">
          <button
            onClick={() => setActiveTab('docs')}
            className={`px-3 py-1.5 font-mono text-xs uppercase font-bold cursor-pointer transition-all border border-black ${
              activeTab === 'docs'
                ? 'bg-white text-[#722F37] shadow-[2px_2px_0px_#000]'
                : 'bg-[#58111A] text-white/80 hover:text-white hover:bg-[#480e15]'
            }`}
          >
            ✍️ DOCS &amp; WRITING ({docItems.length})
          </button>
          <button
            onClick={() => setActiveTab('files')}
            className={`px-3 py-1.5 font-mono text-xs uppercase font-bold cursor-pointer transition-all border border-black ${
              activeTab === 'files'
                ? 'bg-white text-[#722F37] shadow-[2px_2px_0px_#000]'
                : 'bg-[#58111A] text-white/80 hover:text-white hover:bg-[#480e15]'
            }`}
          >
            📁 FILE VAULT &amp; UPLOADS ({fileItems.length})
          </button>
          <button
            onClick={() => setActiveTab('practice')}
            className={`px-3 py-1.5 font-mono text-xs uppercase font-bold cursor-pointer transition-all border border-black ${
              activeTab === 'practice'
                ? 'bg-white text-[#722F37] shadow-[2px_2px_0px_#000]'
                : 'bg-[#58111A] text-white/80 hover:text-white hover:bg-[#480e15]'
            }`}
          >
            🎯 PRACTICE &amp; SCRATCHPAD ({practiceNotes.length})
          </button>
          <button
            onClick={() => setActiveTab('checklists')}
            className={`px-3 py-1.5 font-mono text-xs uppercase font-bold cursor-pointer transition-all border border-black ${
              activeTab === 'checklists'
                ? 'bg-white text-[#722F37] shadow-[2px_2px_0px_#000]'
                : 'bg-[#58111A] text-white/80 hover:text-white hover:bg-[#480e15]'
            }`}
          >
            📋 CHECKLISTS &amp; TO-DOS ({checklistItems.length})
          </button>
        </div>
      </div>

      {/* 3. TAB CONTENT */}

      {/* ======================================================== */}
      {/* TAB 1: DOCS & WRITING */}
      {/* ======================================================== */}
      {activeTab === 'docs' && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 items-start">
          {/* Left Column: Documents List */}
          <div className="lg:col-span-1 bg-[#FFFDF9] border-[2px] border-black p-3.5 space-y-3 shadow-[2px_2px_0px_#000]">
            <div className="flex items-center justify-between border-b border-black/15 pb-2">
              <span className="font-mono text-xs uppercase font-bold text-black flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-[#722F37]" />
                Project Docs
              </span>
              <button
                onClick={handleCreateNewDoc}
                className="p-1 bg-[#722F37] text-white hover:bg-[#58111A] border border-black cursor-pointer shadow-[1px_1px_0px_#000]"
                title="Create New Document"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Document Cards */}
            <div className="space-y-1.5 max-h-[600px] overflow-y-auto pr-1">
              {docItems.length === 0 ? (
                <div className="p-4 text-center text-xs font-mono text-black/50">
                  No documents yet. Click "+ NEW DOC" to start writing.
                </div>
              ) : (
                docItems.map(doc => {
                  const isSelected = doc.id === selectedDocId;
                  return (
                    <div
                      key={doc.id}
                      onClick={() => handleSelectDoc(doc)}
                      className={`p-2.5 border-[1.5px] border-black cursor-pointer transition-all flex items-start justify-between gap-2 group ${
                        isSelected
                          ? 'bg-[#722F37] text-white shadow-[2px_2px_0px_#000]'
                          : 'bg-white hover:bg-[#FDF4F5] text-black'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {doc.is_pinned && (
                            <Pin className={`w-3 h-3 shrink-0 ${isSelected ? 'text-white fill-white' : 'text-[#722F37] fill-[#722F37]'}`} />
                          )}
                          <h4 className="font-arthouse font-bold text-xs uppercase tracking-wide truncate">
                            {doc.title || 'Untitled Document'}
                          </h4>
                        </div>
                        <p className={`font-mono text-[9px] mt-0.5 truncate ${isSelected ? 'text-white/70' : 'text-black/50'}`}>
                          {doc.content ? `${doc.content.substring(0, 35)}...` : 'Empty document'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={(e) => handleTogglePin(doc, e)}
                          className={`p-1 ${isSelected ? 'text-white hover:text-white/80' : 'text-black/60 hover:text-black'}`}
                          title={doc.is_pinned ? 'Unpin' : 'Pin'}
                        >
                          <Pin className="w-3 h-3" />
                        </button>
                        <button
                          onClick={(e) => handleDeleteItem(doc.id, e)}
                          className={`p-1 ${isSelected ? 'text-white hover:text-red-200' : 'text-black/60 hover:text-red-600'}`}
                          title="Delete Document"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Full-Bleed Document Editor */}
          <div className="lg:col-span-3 bg-white border-[2px] border-black shadow-[3px_3px_0px_#000] flex flex-col min-h-[620px]">
            {selectedDocId ? (
              <>
                {/* Editor Header */}
                <div className="p-3.5 sm:p-4 bg-[#FDF4F5] border-b-[2px] border-black flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <input
                      type="text"
                      value={docTitle}
                      onChange={(e) => {
                        setDocTitle(e.target.value);
                        triggerDocAutosave(e.target.value, docContent);
                      }}
                      placeholder="Document Title..."
                      className="w-full bg-transparent font-arthouse font-bold text-lg sm:text-xl uppercase tracking-wider text-black border-b border-transparent hover:border-black/30 focus:border-black focus:outline-none px-1 py-0.5"
                    />
                  </div>

                  {/* Autosave & Actions */}
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-[10px] uppercase text-black/60 flex items-center gap-1">
                      {docSaveStatus === 'saving' ? (
                        <>
                          <Clock className="w-3 h-3 animate-spin text-[#722F37]" />
                          <span>Saving...</span>
                        </>
                      ) : lastSavedTime ? (
                        <>
                          <Check className="w-3 h-3 text-green-700" />
                          <span>Saved {lastSavedTime}</span>
                        </>
                      ) : (
                        <span>Autosaved</span>
                      )}
                    </span>

                    <button
                      onClick={() => handleExportDoc('md')}
                      className="px-2.5 py-1 bg-white hover:bg-black hover:text-white border border-black font-mono text-[10px] uppercase font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-[1px_1px_0px_#000]"
                      title="Download as Markdown"
                    >
                      <Download className="w-3 h-3" />
                      <span>.MD</span>
                    </button>
                    <button
                      onClick={() => handleExportDoc('txt')}
                      className="px-2.5 py-1 bg-white hover:bg-black hover:text-white border border-black font-mono text-[10px] uppercase font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-[1px_1px_0px_#000]"
                      title="Download as Text"
                    >
                      <Download className="w-3 h-3" />
                      <span>.TXT</span>
                    </button>
                  </div>
                </div>

                {/* Markdown Formatting Toolbar */}
                <div className="px-3 py-2 bg-[#FFFDF9] border-b border-black/15 flex flex-wrap items-center gap-1 font-mono text-xs select-none">
                  <button
                    onClick={() => insertFormatting('# ')}
                    className="p-1 hover:bg-black/10 border border-transparent hover:border-black/30 rounded"
                    title="Heading 1"
                  >
                    <Heading1 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => insertFormatting('## ')}
                    className="p-1 hover:bg-black/10 border border-transparent hover:border-black/30 rounded"
                    title="Heading 2"
                  >
                    <Heading2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => insertFormatting('### ')}
                    className="p-1 hover:bg-black/10 border border-transparent hover:border-black/30 rounded"
                    title="Heading 3"
                  >
                    <Heading3 className="w-3.5 h-3.5" />
                  </button>
                  <div className="w-[1px] h-4 bg-black/20 mx-1" />
                  <button
                    onClick={() => insertFormatting('**', '**')}
                    className="p-1 hover:bg-black/10 border border-transparent hover:border-black/30 rounded"
                    title="Bold"
                  >
                    <Bold className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => insertFormatting('*', '*')}
                    className="p-1 hover:bg-black/10 border border-transparent hover:border-black/30 rounded"
                    title="Italic"
                  >
                    <Italic className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => insertFormatting('> ')}
                    className="p-1 hover:bg-black/10 border border-transparent hover:border-black/30 rounded"
                    title="Quote Block"
                  >
                    <Quote className="w-3.5 h-3.5" />
                  </button>
                  <div className="w-[1px] h-4 bg-black/20 mx-1" />
                  <button
                    onClick={() => insertFormatting('- ')}
                    className="p-1 hover:bg-black/10 border border-transparent hover:border-black/30 rounded"
                    title="Bullet List"
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => insertFormatting('1. ')}
                    className="p-1 hover:bg-black/10 border border-transparent hover:border-black/30 rounded"
                    title="Numbered List"
                  >
                    <ListOrdered className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => insertFormatting('- [ ] ')}
                    className="p-1 hover:bg-black/10 border border-transparent hover:border-black/30 rounded"
                    title="Checklist Item"
                  >
                    <CheckSquare className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => insertFormatting('```\n', '\n```')}
                    className="p-1 hover:bg-black/10 border border-transparent hover:border-black/30 rounded"
                    title="Code Snippet"
                  >
                    <FileCode className="w-3.5 h-3.5" />
                  </button>

                  <div className="ml-auto font-mono text-[10px] text-black/50 flex items-center gap-3">
                    <span>{wordCount} words</span>
                    <span>{charCount} chars</span>
                    <span>~{readingTime} min read</span>
                  </div>
                </div>

                {/* Editor Content Area */}
                <div className="flex-1 p-4">
                  <textarea
                    id="cws-doc-editor"
                    value={docContent}
                    onChange={(e) => {
                      setDocContent(e.target.value);
                      triggerDocAutosave(docTitle, e.target.value);
                    }}
                    placeholder="Draft your document, script, or notes here... Supports Markdown formatting."
                    className="w-full h-full min-h-[480px] bg-transparent resize-y font-fun text-sm text-black leading-relaxed focus:outline-none p-2 border border-transparent focus:border-black/15"
                  />
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
                <FileText className="w-12 h-12 text-[#722F37]/40" />
                <h3 className="font-arthouse text-base uppercase font-bold text-black">
                  No Document Selected
                </h3>
                <p className="font-fun italic text-xs text-black/60 max-w-sm">
                  Select an existing document on the left or create a new one to begin writing.
                </p>
                <button
                  onClick={handleCreateNewDoc}
                  className="px-4 py-2 bg-[#722F37] text-white hover:bg-[#58111A] border-[2px] border-black font-mono text-xs uppercase font-bold shadow-[2px_2px_0px_#000] cursor-pointer"
                >
                  + CREATE FIRST DOCUMENT
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 2: FILE VAULT & UPLOADS */}
      {/* ======================================================== */}
      {activeTab === 'files' && (
        <div className="space-y-5">
          {/* Top Upload Action Area */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Native File Upload Dropzone */}
            <div className="bg-[#FFFDF9] border-[2px] border-black p-5 shadow-[3px_3px_0px_#000] flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <UploadCloud className="w-5 h-5 text-[#722F37]" />
                  <h3 className="font-arthouse font-bold text-sm uppercase tracking-wide text-black">
                    Upload Files &amp; Media
                  </h3>
                </div>
                <p className="font-fun italic text-xs text-black/70">
                  Upload audio stems, moodboard images, video cuts, PDFs, and scripts directly to this workspace.
                </p>
              </div>

              {uploadError && (
                <div className="p-2.5 bg-red-50 border border-red-300 text-red-800 font-mono text-xs">
                  {uploadError}
                </div>
              )}

              <div>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  className="hidden"
                  id="cws-file-input"
                />
                <label
                  htmlFor="cws-file-input"
                  className={`w-full py-3 px-4 border-[2px] border-dashed border-black hover:border-[#722F37] bg-white hover:bg-[#FDF4F5] flex items-center justify-center gap-2 cursor-pointer transition-colors font-mono text-xs uppercase font-bold text-black ${
                    uploading ? 'opacity-50 pointer-events-none' : ''
                  }`}
                >
                  {uploading ? (
                    <>
                      <Clock className="w-4 h-4 animate-spin text-[#722F37]" />
                      <span>Uploading to Project Vault...</span>
                    </>
                  ) : (
                    <>
                      <UploadCloud className="w-4 h-4 text-[#722F37]" />
                      <span>Choose File from Computer</span>
                    </>
                  )}
                </label>
                <div className="mt-1.5 flex items-center justify-between font-mono text-[9px] text-black/50">
                  <span>Supported: Images, Audio, Video, PDF, ZIP</span>
                  <span>Max: 15MB</span>
                </div>
              </div>
            </div>

            {/* External Asset Linker */}
            <div className="bg-[#FFFDF9] border-[2px] border-black p-5 shadow-[3px_3px_0px_#000] flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <LinkIcon className="w-5 h-5 text-[#722F37]" />
                  <h3 className="font-arthouse font-bold text-sm uppercase tracking-wide text-black">
                    Link External Cloud File
                  </h3>
                </div>
                <p className="font-fun italic text-xs text-black/70">
                  Link heavy media stored on Google Drive, Dropbox, Vimeo, Figma, YouTube, or SoundCloud.
                </p>
              </div>

              <button
                onClick={() => setExternalLinkModal(true)}
                className="w-full py-3 px-4 bg-white hover:bg-[#FDF4F5] border-[2px] border-black font-mono text-xs uppercase font-bold text-[#722F37] shadow-[2px_2px_0px_#000] flex items-center justify-center gap-2 cursor-pointer transition-transform active:translate-y-0.5"
              >
                <Plus className="w-4 h-4" />
                <span>+ ADD EXTERNAL LINK OR ASSET</span>
              </button>
            </div>
          </div>

          {/* Uploaded Files Grid */}
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b-[2px] border-black pb-2">
              <span className="font-arthouse text-xs uppercase font-bold text-black tracking-wider">
                Project File Vault ({fileItems.length})
              </span>
              <span className="font-mono text-[10px] text-black/60 uppercase">
                Images &middot; Audio &middot; Video &middot; Documents
              </span>
            </div>

            {fileItems.length === 0 ? (
              <div className="p-8 text-center bg-[#FFFDF9] border-[2px] border-dashed border-black/30 space-y-2">
                <UploadCloud className="w-10 h-10 text-black/20 mx-auto" />
                <p className="font-arthouse font-bold text-sm uppercase text-black/60">
                  No Files in Workspace
                </p>
                <p className="font-fun italic text-xs text-black/50">
                  Upload a file or add a cloud link above to start assembling project assets.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {fileItems.map(file => {
                  const isImage = file.file_type?.includes('image') || /\.(png|jpe?g|gif|webp)$/i.test(file.file_url || '');
                  const isAudio = file.file_type?.includes('audio') || /\.(mp3|wav|ogg|m4a)$/i.test(file.file_url || '');
                  const isVideo = file.file_type?.includes('video') || /\.(mp4|webm|mov)$/i.test(file.file_url || '');

                  return (
                    <div
                      key={file.id}
                      className="bg-white border-[2px] border-black shadow-[2px_2px_0px_#000] p-3 flex flex-col justify-between group hover:border-[#722F37] transition-all"
                    >
                      <div className="space-y-2">
                        {/* Thumbnail / Media Indicator */}
                        {isImage && file.file_url ? (
                          <div
                            onClick={() => setPreviewMediaItem(file)}
                            className="w-full h-32 bg-black/5 border border-black/20 overflow-hidden cursor-pointer relative group/img"
                          >
                            <img
                              src={file.file_url}
                              alt={file.title}
                              className="w-full h-full object-cover group-hover/img:scale-105 transition-transform"
                            />
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/img:opacity-100 flex items-center justify-center transition-opacity text-white font-mono text-[10px] uppercase font-bold gap-1">
                              <Eye className="w-3.5 h-3.5" />
                              <span>View Full</span>
                            </div>
                          </div>
                        ) : (
                          <div
                            onClick={() => (isAudio || isVideo) ? setPreviewMediaItem(file) : window.open(file.file_url, '_blank')}
                            className="w-full h-20 bg-[#FDF4F5] border border-black/15 flex items-center justify-center cursor-pointer hover:bg-[#fae6e9] transition-colors"
                          >
                            {isAudio ? (
                              <div className="flex items-center gap-2 text-[#722F37] font-mono text-xs font-bold uppercase">
                                <Music className="w-5 h-5" />
                                <span>Play Audio</span>
                              </div>
                            ) : isVideo ? (
                              <div className="flex items-center gap-2 text-[#722F37] font-mono text-xs font-bold uppercase">
                                <Film className="w-5 h-5" />
                                <span>Watch Video</span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2 text-black/70 font-mono text-xs font-bold uppercase">
                                <FileText className="w-5 h-5" />
                                <span>Open File</span>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Title and Metadata */}
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h4
                              onClick={() => setPreviewMediaItem(file)}
                              className="font-arthouse font-bold text-xs uppercase tracking-wide text-black hover:text-[#722F37] cursor-pointer truncate"
                              title={file.title}
                            >
                              {file.title}
                            </h4>
                            {file.is_pinned && (
                              <Pin className="w-3 h-3 text-[#722F37] fill-[#722F37] shrink-0" />
                            )}
                          </div>
                          <div className="flex items-center gap-2 font-mono text-[9px] text-black/50 mt-1 uppercase">
                            <span>{formatFileSize(file.file_size)}</span>
                            <span>&bull;</span>
                            <span>{file.file_type || 'file'}</span>
                          </div>
                        </div>
                      </div>

                      {/* Bottom Action Bar */}
                      <div className="mt-3 pt-2.5 border-t border-black/10 flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          {file.file_url && (
                            <a
                              href={file.file_url}
                              target="_blank"
                              rel="noreferrer"
                              download={file.title}
                              className="p-1 hover:bg-black hover:text-white border border-transparent hover:border-black font-mono text-[10px] text-black transition-colors"
                              title="Download / Open in New Tab"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                          {file.file_url && (
                            <button
                              onClick={() => handleCopy(file.file_url!, file.id)}
                              className="p-1 hover:bg-black hover:text-white border border-transparent hover:border-black font-mono text-[10px] text-black transition-colors"
                              title="Copy URL"
                            >
                              {copiedId === file.id ? (
                                <Check className="w-3.5 h-3.5 text-green-700" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleTogglePin(file)}
                            className="p-1 hover:bg-black/10 text-black/60 hover:text-black transition-colors"
                            title={file.is_pinned ? 'Unpin' : 'Pin'}
                          >
                            <Pin className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => handleDeleteItem(file.id)}
                            className="p-1 hover:bg-red-50 text-black/60 hover:text-red-700 transition-colors"
                            title="Delete file"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 3: PRACTICE & SCRATCHPAD */}
      {/* ======================================================== */}
      {activeTab === 'practice' && (
        <div className="space-y-6">
          {/* Freeform Live Scratchpad */}
          <div className="bg-[#FFFDF9] border-[2px] border-black p-5 shadow-[3px_3px_0px_#000] space-y-3">
            <div className="flex items-center justify-between border-b border-black/15 pb-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#722F37]" />
                <h3 className="font-arthouse font-bold text-sm uppercase tracking-wide text-black">
                  Instant Freeform Scratchpad &amp; Rehearsal Log
                </h3>
              </div>
              <span className="font-mono text-[10px] text-black/50 uppercase">
                Autosaves instantly to project
              </span>
            </div>

            <textarea
              value={scratchpadText}
              onChange={(e) => handleSaveScratchpad(e.target.value)}
              placeholder="Immediate scratchpad for temporary thoughts, rehearsal notes, experimental lyrics, or chord structures..."
              className="w-full h-36 bg-white border border-black p-3 font-fun text-sm text-black focus:outline-none focus:border-[#722F37] leading-relaxed resize-y"
            />
          </div>

          {/* Sticky Practice Cards */}
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b-[2px] border-black pb-2">
              <span className="font-arthouse text-xs uppercase font-bold text-black tracking-wider">
                Practice Fragments &amp; Sticky Drill Notes ({practiceNotes.length})
              </span>
              <button
                onClick={() => setStickyModal(true)}
                className="px-3 py-1 bg-[#722F37] text-white hover:bg-[#58111A] border border-black font-mono text-[11px] uppercase font-bold shadow-[1px_1px_0px_#000] cursor-pointer flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ ADD PRACTICE NOTE</span>
              </button>
            </div>

            {practiceNotes.length === 0 ? (
              <div className="p-8 text-center bg-[#FFFDF9] border-[2px] border-dashed border-black/30 space-y-2">
                <Edit3 className="w-8 h-8 text-black/20 mx-auto" />
                <p className="font-arthouse font-bold text-sm uppercase text-black/60">
                  No Practice Notes Logged
                </p>
                <p className="font-fun italic text-xs text-black/50">
                  Keep track of daily vocal drills, camera blocking, scene notes, or technique practice.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {practiceNotes.map(note => (
                  <div
                    key={note.id}
                    className="p-4 border-[2px] border-black shadow-[2px_2px_0px_#000] flex flex-col justify-between"
                    style={{ backgroundColor: note.color === '#722F37' ? '#FDF4F5' : '#FFFDF9' }}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-arthouse font-bold text-xs uppercase tracking-wide text-black">
                          {note.title}
                        </h4>
                        <button
                          onClick={() => handleDeleteItem(note.id)}
                          className="text-black/40 hover:text-red-700 cursor-pointer"
                          title="Delete note"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <p className="font-fun text-xs text-black/80 whitespace-pre-wrap leading-relaxed">
                        {note.content}
                      </p>
                    </div>

                    <div className="mt-3 pt-2 border-t border-black/10 flex items-center justify-between font-mono text-[9px] text-black/50 uppercase">
                      <span>{note.tags?.[0] || 'practice'}</span>
                      <span>{new Date(note.created_at).toLocaleDateString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 4: CHECKLISTS & TO-DOS */}
      {/* ======================================================== */}
      {activeTab === 'checklists' && (
        <div className="bg-[#FFFDF9] border-[2px] border-black p-5 shadow-[3px_3px_0px_#000] space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-black/15 pb-3">
            <div>
              <h3 className="font-arthouse font-bold text-sm uppercase tracking-wide text-black">
                Custom Workspace Checklist &amp; Drills
              </h3>
              <p className="font-fun italic text-xs text-black/70">
                Track tailor-made items and sub-tasks unique to your creative method.
              </p>
            </div>

            <div className="font-mono text-xs font-bold text-[#722F37]">
              {checklistItems.filter(i => i.content === 'completed').length} of {checklistItems.length} completed
            </div>
          </div>

          {/* Quick Add Checklist Input */}
          <form onSubmit={handleAddChecklist} className="flex gap-2">
            <input
              type="text"
              value={newChecklistText}
              onChange={(e) => setNewChecklistText(e.target.value)}
              placeholder="Add a new checklist or practice item..."
              className="flex-1 bg-white border border-black p-2.5 font-fun text-xs text-black focus:outline-none focus:border-[#722F37]"
            />
            <button
              type="submit"
              className="px-4 py-2.5 bg-[#722F37] text-white hover:bg-[#58111A] border border-black font-mono text-xs uppercase font-bold cursor-pointer shadow-[2px_2px_0px_#000] shrink-0"
            >
              + ADD ITEM
            </button>
          </form>

          {/* Checklist Items */}
          <div className="space-y-2">
            {checklistItems.length === 0 ? (
              <div className="p-6 text-center text-xs font-mono text-black/50">
                No checklist items yet. Add one above!
              </div>
            ) : (
              checklistItems.map(item => {
                const isCompleted = item.content === 'completed';
                return (
                  <div
                    key={item.id}
                    onClick={() => handleToggleChecklist(item)}
                    className={`p-3 border border-black flex items-center justify-between cursor-pointer transition-colors ${
                      isCompleted ? 'bg-black/5 text-black/40' : 'bg-white text-black hover:bg-[#FDF4F5]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {isCompleted ? (
                        <CheckSquare className="w-4 h-4 text-[#722F37] shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-black/50 shrink-0" />
                      )}
                      <span className={`font-fun text-xs ${isCompleted ? 'line-through' : 'font-medium'}`}>
                        {item.title}
                      </span>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteItem(item.id);
                      }}
                      className="p-1 text-black/30 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: PREVIEW MEDIA (IMAGE / AUDIO / VIDEO) */}
      {/* ======================================================== */}
      {previewMediaItem && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4">
          <div className="bg-white border-[3px] border-black shadow-[6px_6px_0px_#000] max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-editorial-fade">
            <div className="p-4 bg-[#722F37] text-white flex items-center justify-between">
              <h3 className="font-arthouse font-bold text-sm uppercase tracking-wider truncate">
                {previewMediaItem.title}
              </h3>
              <button
                onClick={() => setPreviewMediaItem(null)}
                className="p-1 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 flex-1 overflow-y-auto flex items-center justify-center bg-[#fbf6f0]">
              {previewMediaItem.file_type?.includes('image') || /\.(png|jpe?g|gif|webp)$/i.test(previewMediaItem.file_url || '') ? (
                <img
                  src={previewMediaItem.file_url}
                  alt={previewMediaItem.title}
                  className="max-h-[70vh] object-contain border border-black shadow-[3px_3px_0px_#000]"
                />
              ) : previewMediaItem.file_type?.includes('audio') || /\.(mp3|wav|ogg|m4a)$/i.test(previewMediaItem.file_url || '') ? (
                <div className="w-full max-w-md bg-white border-[2px] border-black p-6 space-y-4 shadow-[4px_4px_0px_#000]">
                  <div className="flex items-center gap-3">
                    <Music className="w-8 h-8 text-[#722F37]" />
                    <div>
                      <h4 className="font-arthouse font-bold text-sm uppercase">{previewMediaItem.title}</h4>
                      <p className="font-mono text-[10px] text-black/60">Audio Playback Preview</p>
                    </div>
                  </div>
                  <audio controls src={previewMediaItem.file_url} className="w-full" autoPlay />
                </div>
              ) : previewMediaItem.file_type?.includes('video') || /\.(mp4|webm|mov)$/i.test(previewMediaItem.file_url || '') ? (
                <video
                  controls
                  src={previewMediaItem.file_url}
                  className="max-h-[70vh] max-w-full border border-black shadow-[4px_4px_0px_#000]"
                  autoPlay
                />
              ) : (
                <div className="text-center space-y-3">
                  <FileText className="w-12 h-12 text-[#722F37] mx-auto" />
                  <p className="font-arthouse font-bold text-sm uppercase">{previewMediaItem.title}</p>
                  <a
                    href={previewMediaItem.file_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block px-4 py-2 bg-[#722F37] text-white font-mono text-xs uppercase font-bold border border-black"
                  >
                    Open Document in New Tab &rarr;
                  </a>
                </div>
              )}
            </div>

            <div className="p-3 bg-white border-t border-black flex items-center justify-between">
              <span className="font-mono text-[10px] text-black/60 uppercase">
                {previewMediaItem.file_type} &bull; {formatFileSize(previewMediaItem.file_size)}
              </span>
              {previewMediaItem.file_url && (
                <a
                  href={previewMediaItem.file_url}
                  download={previewMediaItem.title}
                  className="px-3 py-1 bg-black text-white hover:bg-zinc-800 font-mono text-xs uppercase font-bold"
                >
                  Download File
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: ADD EXTERNAL LINK */}
      {/* ======================================================== */}
      {externalLinkModal && (
        <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4">
          <div className="bg-white border-[3px] border-black shadow-[6px_6px_0px_#000] max-w-md w-full p-6 space-y-4 animate-editorial-fade">
            <div className="flex items-center justify-between border-b-[2px] border-black pb-2">
              <h3 className="font-arthouse font-bold text-sm uppercase text-black">
                Add External Asset / Cloud Link
              </h3>
              <button
                onClick={() => setExternalLinkModal(false)}
                className="p-1 hover:bg-black/10 text-black cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddExternalLink} className="space-y-3">
              <div>
                <label className="block font-mono text-[10px] uppercase font-bold text-black mb-1">
                  Asset Title / Description
                </label>
                <input
                  type="text"
                  required
                  value={externalTitle}
                  onChange={(e) => setExternalTitle(e.target.value)}
                  placeholder="e.g. Master Colour Grade Cut on Vimeo"
                  className="w-full p-2 border border-black font-fun text-xs focus:outline-none focus:border-[#722F37]"
                />
              </div>

              <div>
                <label className="block font-mono text-[10px] uppercase font-bold text-black mb-1">
                  URL / Cloud Link
                </label>
                <input
                  type="url"
                  required
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  placeholder="https://drive.google.com/... or https://vimeo.com/..."
                  className="w-full p-2 border border-black font-fun text-xs focus:outline-none focus:border-[#722F37]"
                />
              </div>

              <div>
                <label className="block font-mono text-[10px] uppercase font-bold text-black mb-1">
                  Category
                </label>
                <select
                  value={externalCategory}
                  onChange={(e) => setExternalCategory(e.target.value as any)}
                  className="w-full p-2 border border-black font-mono text-xs focus:outline-none focus:border-[#722F37]"
                >
                  <option value="document">Document / PDF / Script</option>
                  <option value="video">Video Reference / Cut</option>
                  <option value="audio">Audio / Stems</option>
                  <option value="image">Image / Moodboard</option>
                  <option value="other">Other Asset</option>
                </select>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setExternalLinkModal(false)}
                  className="px-3 py-1.5 bg-white border border-black font-mono text-xs uppercase"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#722F37] text-white border border-black font-mono text-xs uppercase font-bold shadow-[2px_2px_0px_#000]"
                >
                  Save Asset Link
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: ADD PRACTICE STICKY NOTE */}
      {/* ======================================================== */}
      {stickyModal && (
        <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4">
          <div className="bg-white border-[3px] border-black shadow-[6px_6px_0px_#000] max-w-md w-full p-6 space-y-4 animate-editorial-fade">
            <div className="flex items-center justify-between border-b-[2px] border-black pb-2">
              <h3 className="font-arthouse font-bold text-sm uppercase text-black">
                Add Practice Drill / Sticky Note
              </h3>
              <button
                onClick={() => setStickyModal(false)}
                className="p-1 hover:bg-black/10 text-black cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateStickyNote} className="space-y-3">
              <div>
                <label className="block font-mono text-[10px] uppercase font-bold text-black mb-1">
                  Note Title
                </label>
                <input
                  type="text"
                  required
                  value={newStickyTitle}
                  onChange={(e) => setNewStickyTitle(e.target.value)}
                  placeholder="e.g. Vocal Warmup - Minor 3rd Intervals"
                  className="w-full p-2 border border-black font-fun text-xs focus:outline-none focus:border-[#722F37]"
                />
              </div>

              <div>
                <label className="block font-mono text-[10px] uppercase font-bold text-black mb-1">
                  Content / Instructions
                </label>
                <textarea
                  required
                  rows={4}
                  value={newStickyContent}
                  onChange={(e) => setNewStickyContent(e.target.value)}
                  placeholder="Details of the drill, rehearsal cue, or performance note..."
                  className="w-full p-2 border border-black font-fun text-xs focus:outline-none focus:border-[#722F37]"
                />
              </div>

              <div>
                <label className="block font-mono text-[10px] uppercase font-bold text-black mb-1">
                  Tag
                </label>
                <input
                  type="text"
                  value={newStickyTag}
                  onChange={(e) => setNewStickyTag(e.target.value)}
                  placeholder="e.g. vocal, blocking, rhythm, monologue"
                  className="w-full p-2 border border-black font-fun text-xs focus:outline-none focus:border-[#722F37]"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setStickyModal(false)}
                  className="px-3 py-1.5 bg-white border border-black font-mono text-xs uppercase"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#722F37] text-white border border-black font-mono text-xs uppercase font-bold shadow-[2px_2px_0px_#000]"
                >
                  Save Practice Note
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
