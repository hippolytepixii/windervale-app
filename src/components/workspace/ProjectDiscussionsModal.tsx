import React, { useState, useEffect, useRef } from 'react';
import { MessageSquare, Send, Trash2, X, Users, RefreshCw } from 'lucide-react';
import { api } from '../../services/api';
import { ProjectDiscussion } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { MonogramSeal } from '../common/MonogramSeal';

interface ProjectDiscussionsModalProps {
  projectId: string;
  projectTitle: string;
  isOpen: boolean;
  onClose: () => void;
  userRole?: 'owner' | 'member' | 'viewer';
}

const CATEGORIES = [
  { id: 'all', label: 'ALL THREADS' },
  { id: 'general', label: 'GENERAL' },
  { id: 'creative', label: 'CREATIVE' },
  { id: 'technical', label: 'TECHNICAL' },
  { id: 'production', label: 'PRODUCTION' }
];

export const ProjectDiscussionsModal: React.FC<ProjectDiscussionsModalProps> = ({
  projectId,
  projectTitle,
  isOpen,
  onClose,
  userRole = 'viewer'
}) => {
  const { user } = useAuth();
  const [discussions, setDiscussions] = useState<ProjectDiscussion[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<'general' | 'creative' | 'technical' | 'production'>('general');
  const [activeFilter, setActiveFilter] = useState('all');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Initial load and live polling every 3 seconds while chat is open
  useEffect(() => {
    if (!isOpen) return;

    loadDiscussions(true);

    const interval = setInterval(() => {
      loadDiscussions(false);
    }, 3000);

    return () => clearInterval(interval);
  }, [isOpen, projectId]);

  // Auto-scroll to bottom on message updates
  useEffect(() => {
    if (isOpen && !loading) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [discussions, isOpen, loading]);

  const loadDiscussions = async (isInitial = false) => {
    if (isInitial) setLoading(true);
    else setRefreshing(true);

    try {
      const data = await api.getProjectDiscussions(projectId);
      setDiscussions(data.discussions || []);
    } catch (err: any) {
      console.error('Failed to load discussions:', err);
    } finally {
      if (isInitial) setLoading(false);
      setRefreshing(false);
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!content.trim() || submitting) return;

    setSubmitting(true);
    setError(null);
    try {
      const res = await api.createProjectDiscussion(projectId, {
        content: content.trim(),
        category
      });
      setDiscussions((prev) => [...prev, res.discussion]);
      setContent('');
      if (textareaRef.current) {
        textareaRef.current.focus();
      }
    } catch (err: any) {
      setError(err.message || 'Failed to post message.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleDeleteMessage = async (id: string) => {
    if (!confirm('Remove this message from the project chat?')) return;
    try {
      await api.deleteProjectDiscussion(projectId, id);
      setDiscussions((prev) => prev.filter((d) => d.id !== id));
    } catch (err: any) {
      console.error('Failed to delete discussion message:', err);
    }
  };

  if (!isOpen) return null;

  const filteredDiscussions = discussions.filter((d) => {
    if (activeFilter === 'all') return true;
    return d.category === activeFilter;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-black/80 backdrop-blur-xs animate-editorial-fade">
      <div className="bg-[#fbf6f0] border-[2.5px] border-black w-full max-w-3xl h-[90vh] max-h-[780px] shadow-[6px_6px_0px_#000] flex flex-col relative overflow-hidden">
        
        {/* Header Bar */}
        <div className="p-3.5 sm:p-4 border-b-[2px] border-black bg-white flex items-center justify-between shrink-0 shadow-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 bg-black text-white shrink-0">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs uppercase font-black tracking-wider text-black truncate">
                  PROJECT GROUP CHAT
                </span>
                <span className="font-mono text-[9px] uppercase px-1.5 py-0.5 bg-black text-white font-bold shrink-0">
                  {projectTitle}
                </span>
              </div>
              <p className="font-fun text-[11px] text-black/60 truncate mt-0.5">
                Realtime production dialogue & team directives ({discussions.length} messages)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => loadDiscussions(false)}
              className="p-1.5 border border-black hover:bg-black hover:text-white cursor-pointer transition-colors"
              title="Refresh messages"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="p-1.5 border-[1.5px] border-black hover:bg-black hover:text-white cursor-pointer transition-colors"
              title="Close Chat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="px-3.5 py-2 bg-[#f4ebe1] border-b border-black flex items-center gap-1.5 overflow-x-auto shrink-0 select-none">
          <span className="font-mono text-[9px] uppercase font-bold text-black/60 mr-1 shrink-0">
            CHANNEL:
          </span>
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setActiveFilter(cat.id)}
              className={`px-2.5 py-1 font-mono text-[10px] uppercase font-bold border transition-colors cursor-pointer shrink-0 ${
                activeFilter === cat.id
                  ? 'bg-black text-white border-black shadow-[1px_1px_0px_#000]'
                  : 'bg-white text-black border-black/40 hover:bg-black hover:text-white'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Group Chat Messages Feed */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-3.5 bg-[#fbf6f0]">
          {loading ? (
            <div className="text-center py-20 font-mono text-xs text-black/60 animate-pulse font-bold">
              OPENING SECURE PROJECT DIALOGUE STREAM...
            </div>
          ) : filteredDiscussions.length === 0 ? (
            <div className="text-center py-16 border-2 border-dashed border-black/25 p-8 bg-white/70 max-w-md mx-auto my-6 space-y-2">
              <MessageSquare className="w-8 h-8 text-black/40 mx-auto" />
              <h4 className="font-fun font-bold text-base text-black">
                {activeFilter === 'all' ? 'No messages in this project yet' : `No ${activeFilter} messages yet`}
              </h4>
              <p className="font-fun text-xs text-black/70 leading-relaxed">
                Start the dialogue. Post creative decisions, technical updates, or production directives for your crew.
              </p>
            </div>
          ) : (
            filteredDiscussions.map((d) => {
              const isMe = user?.id === d.user_id;
              const canDelete = isMe || userRole === 'owner';

              return (
                <div
                  key={d.id}
                  className={`flex gap-2.5 ${isMe ? 'justify-end' : 'justify-start'}`}
                >
                  {/* Left Avatar for other collaborators */}
                  {!isMe && (
                    <div className="shrink-0 mt-1">
                      {d.author_avatar ? (
                        <img
                          src={d.author_avatar}
                          alt={d.author_name}
                          className="w-7 h-7 rounded-full object-cover border border-black"
                        />
                      ) : (
                        <MonogramSeal name={d.author_name || 'Member'} size="xs" />
                      )}
                    </div>
                  )}

                  {/* Message Bubble */}
                  <div
                    className={`max-w-[85%] sm:max-w-[75%] p-3.5 border-[2px] border-black transition-all ${
                      isMe
                        ? 'bg-white text-black shadow-[3px_3px_0px_#000]'
                        : 'bg-[#fffdf9] text-black shadow-[2px_2px_0px_#000]'
                    }`}
                  >
                    {/* Meta Header */}
                    <div className="flex items-center justify-between gap-3 border-b border-black/15 pb-1.5 mb-2 text-[10px] font-mono">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-black uppercase">
                          {isMe ? 'YOU' : d.author_name}
                        </span>
                        {d.author_role && (
                          <span className="px-1 py-0.2 bg-black text-white text-[8px] uppercase font-bold">
                            {d.author_role}
                          </span>
                        )}
                        {d.category && d.category !== 'general' && (
                          <span className="px-1 py-0.2 border border-black font-bold uppercase text-[8px]">
                            {d.category}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-black/50 text-[9px]">
                          {new Date(d.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        {canDelete && (
                          <button
                            onClick={() => handleDeleteMessage(d.id)}
                            className="text-black/40 hover:text-[#C84B31] p-0.5 cursor-pointer transition-colors"
                            title="Delete message"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Message Body */}
                    <p className="font-fun text-xs sm:text-sm text-black leading-relaxed whitespace-pre-wrap break-words">
                      {d.content}
                    </p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Composer (Group Chat Box) */}
        {userRole !== 'viewer' ? (
          <form
            onSubmit={handleSendMessage}
            className="p-3 sm:p-4 border-t-[2px] border-black bg-white shrink-0 space-y-2.5 shadow-lg"
          >
            {error && (
              <div className="p-2 bg-[#C84B31]/10 border border-[#C84B31] text-[#C84B31] font-mono text-xs font-bold">
                {error}
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[9px] uppercase font-bold text-black/60">
                  CATEGORY:
                </span>
                <select
                  value={category}
                  onChange={(e: any) => setCategory(e.target.value)}
                  className="bg-[#fbf6f0] border border-black px-2 py-1 font-mono text-[10px] uppercase font-bold focus:outline-none cursor-pointer"
                >
                  <option value="general">General</option>
                  <option value="creative">Creative</option>
                  <option value="technical">Technical</option>
                  <option value="production">Production</option>
                </select>
              </div>

              <span className="font-mono text-[9px] text-black/40 hidden sm:inline">
                Enter to send &middot; Shift+Enter for new line
              </span>
            </div>

            <div className="flex items-end gap-2">
              <textarea
                ref={textareaRef}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={2}
                placeholder="Type your message to the project crew..."
                className="flex-1 bg-[#fbf6f0] border-[2px] border-black p-2.5 font-fun text-xs sm:text-sm text-black placeholder:text-black/40 focus:outline-none resize-none leading-relaxed"
              />
              <button
                type="submit"
                disabled={submitting || !content.trim()}
                className="h-[62px] px-4 sm:px-6 bg-black text-white hover:bg-zinc-800 border-[2px] border-black font-mono text-xs uppercase font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 transition-colors shrink-0 shadow-[2px_2px_0px_#000]"
                title="Send Message"
              >
                <Send className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">SEND</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="p-3 border-t-[2px] border-black bg-white text-center font-mono text-xs text-black/60 font-bold">
            VIEWER MODE: You can read project discussions, but active project membership is required to chat.
          </div>
        )}

      </div>
    </div>
  );
};
