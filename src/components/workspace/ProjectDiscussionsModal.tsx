import React, { useState, useEffect } from 'react';
import { MessageSquare, Send, Trash2, X, Pin, AlertTriangle, Users } from 'lucide-react';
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
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<'general' | 'creative' | 'technical' | 'production'>('general');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadDiscussions();
    }
  }, [isOpen, projectId]);

  const loadDiscussions = async () => {
    setLoading(true);
    try {
      const data = await api.getProjectDiscussions(projectId);
      setDiscussions(data.discussions || []);
    } catch (err: any) {
      console.error('Failed to load discussions:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;

    setSubmitting(true);
    setError(null);
    try {
      const res = await api.createProjectDiscussion(projectId, {
        title: title.trim() || undefined,
        content: content.trim(),
        category
      });
      setDiscussions((prev) => [...prev, res.discussion]);
      setTitle('');
      setContent('');
    } catch (err: any) {
      setError(err.message || 'Failed to post message.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteMessage = async (id: string) => {
    try {
      await api.deleteProjectDiscussion(projectId, id);
      setDiscussions((prev) => prev.filter((d) => d.id !== id));
    } catch (err: any) {
      console.error('Failed to delete discussion message:', err);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-xs">
      <div className="bg-[#fbf6f0] border-[2.5px] border-black w-full max-w-2xl h-[85vh] max-h-[700px] shadow-[4px_4px_0px_0px_#000] flex flex-col relative">
        {/* Header */}
        <div className="p-4 border-b border-black flex items-center justify-between bg-white shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-black" />
              <span className="font-mono text-xs uppercase font-bold tracking-wider text-black">
                PROJECT DISCUSSIONS : {projectTitle}
              </span>
            </div>
            <p className="font-fun text-[11px] text-black/60 mt-0.5">
              Asynchronous team dialogues, creative directives & production coordination
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 hover:bg-black hover:text-white border border-black cursor-pointer transition-colors"
            title="Close discussions"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Message Feed */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {loading ? (
            <div className="text-center py-12 font-mono text-xs text-black/50">
              Retrieving project dialogue stream...
            </div>
          ) : discussions.length === 0 ? (
            <div className="text-center py-16 border border-dashed border-black/30 p-6 bg-white/50">
              <MessageSquare className="w-8 h-8 text-black/30 mx-auto mb-2" />
              <p className="font-fun font-bold text-sm text-black mb-1">
                No discussions logged yet.
              </p>
              <p className="font-fun text-xs text-black/60 max-w-sm mx-auto">
                Open a production thread, pose a creative question, or post a project update for your crew.
              </p>
            </div>
          ) : (
            discussions.map((d) => {
              const isAuthor = user?.id === d.user_id;
              const canDelete = isAuthor || userRole === 'owner';

              return (
                <div
                  key={d.id}
                  className="bg-white border border-black/30 p-3.5 space-y-2 shadow-[1px_1px_0px_0px_rgba(0,0,0,0.1)]"
                >
                  <div className="flex items-center justify-between border-b border-black/10 pb-1.5">
                    <div className="flex items-center gap-2">
                      {d.author_avatar ? (
                        <img
                          src={d.author_avatar}
                          alt={d.author_name}
                          className="w-5 h-5 rounded-full object-cover border border-black"
                        />
                      ) : (
                        <div className="w-5 h-5 bg-black text-white font-mono text-[9px] flex items-center justify-center font-bold">
                          {d.author_name?.charAt(0) || 'P'}
                        </div>
                      )}
                      <span className="font-fun font-bold text-xs text-black">
                        {d.author_name}
                      </span>
                      {d.author_role && (
                        <span className="font-mono text-[9px] uppercase px-1.5 py-0.2 border border-black/30 text-black/70">
                          {d.author_role}
                        </span>
                      )}
                      {d.category && d.category !== 'general' && (
                        <span className="font-mono text-[9px] uppercase font-bold text-black/50">
                          [{d.category}]
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[9px] text-black/50">
                        {new Date(d.created_at).toLocaleString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </span>
                      {canDelete && (
                        <button
                          onClick={() => handleDeleteMessage(d.id)}
                          className="text-black/40 hover:text-red-700 cursor-pointer p-0.5"
                          title="Delete message"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  {d.title && (
                    <h4 className="font-fun font-bold text-xs text-black">
                      {d.title}
                    </h4>
                  )}

                  <p className="font-fun text-xs text-black/85 leading-relaxed whitespace-pre-wrap">
                    {d.content}
                  </p>
                </div>
              );
            })
          )}
        </div>

        {/* Composer */}
        {userRole !== 'viewer' ? (
          <form
            onSubmit={handleSendMessage}
            className="p-3 border-t border-black bg-white shrink-0 space-y-2"
          >
            {error && (
              <div className="text-[10px] font-mono text-red-700">
                {error}
              </div>
            )}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Topic / Directive subject (optional)..."
                className="flex-1 bg-[#fbf6f0] border border-black/40 px-2.5 py-1.5 font-fun text-xs focus:outline-hidden"
              />
              <select
                value={category}
                onChange={(e: any) => setCategory(e.target.value)}
                className="bg-[#fbf6f0] border border-black/40 px-2 py-1.5 font-mono text-[10px] uppercase font-bold focus:outline-hidden"
              >
                <option value="general">General</option>
                <option value="creative">Creative</option>
                <option value="technical">Technical</option>
                <option value="production">Production</option>
              </select>
            </div>
            <div className="flex gap-2">
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={2}
                placeholder="Write message to project team..."
                className="flex-1 bg-[#fbf6f0] border border-black/40 p-2 font-fun text-xs focus:outline-hidden resize-none"
              />
              <button
                type="submit"
                disabled={submitting || !content.trim()}
                className="px-4 bg-black text-white hover:bg-black/80 font-mono text-xs uppercase font-bold cursor-pointer disabled:opacity-40 flex items-center justify-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Post</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="p-3 border-t border-black bg-white text-center font-mono text-[10px] text-black/50">
            Read-only viewer mode: You can read team discussions but must be an active project member to post.
          </div>
        )}
      </div>
    </div>
  );
};
