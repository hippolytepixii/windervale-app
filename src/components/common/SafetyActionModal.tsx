import React, { useState } from 'react';
import { ShieldAlert, Ban, Flag, X, CheckCircle, AlertTriangle } from 'lucide-react';
import { api } from '../../services/api';

interface SafetyActionModalProps {
  targetUserId: string;
  targetUserName: string;
  isOpen: boolean;
  onClose: () => void;
  onBlocked?: () => void;
}

export const SafetyActionModal: React.FC<SafetyActionModalProps> = ({
  targetUserId,
  targetUserName,
  isOpen,
  onClose,
  onBlocked
}) => {
  const [activeTab, setActiveTab] = useState<'report' | 'block'>('report');
  const [reportReason, setReportReason] = useState('Harassment or inappropriate conduct');
  const [reportDetails, setReportDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.reportUser(targetUserId, reportReason, reportDetails);
      setSuccessMessage('Report submitted. The Windervale curation and safety desk will review this profile.');
      setTimeout(() => {
        onClose();
        setSuccessMessage(null);
      }, 2000);
    } catch (err: any) {
      setError(err.message || 'Failed to submit report. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBlock = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await api.blockUser(targetUserId);
      setSuccessMessage(`${targetUserName} has been blocked.`);
      if (onBlocked) onBlocked();
      setTimeout(() => {
        onClose();
        setSuccessMessage(null);
      }, 1800);
    } catch (err: any) {
      setError(err.message || 'Failed to block practitioner.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-[#fbf6f0] border-[2.5px] border-black w-full max-w-md shadow-[4px_4px_0px_0px_#000] p-6 relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1 hover:bg-black hover:text-white border border-black cursor-pointer transition-colors"
          title="Close dialog"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 mb-4">
          <ShieldAlert className="w-5 h-5 text-black" />
          <h2 className="font-mono text-sm uppercase font-bold tracking-wider text-black">
            Safety & Moderation : {targetUserName}
          </h2>
        </div>

        {/* Tab switch */}
        <div className="flex border-b border-black mb-5">
          <button
            type="button"
            onClick={() => { setActiveTab('report'); setError(null); }}
            className={`flex-1 py-2 font-mono text-xs uppercase font-bold text-center border-b-2 cursor-pointer transition-colors ${
              activeTab === 'report' ? 'border-black bg-white text-black' : 'border-transparent text-black/60 hover:text-black'
            }`}
          >
            <Flag className="w-3.5 h-3.5 inline mr-1.5" />
            Report Profile
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('block'); setError(null); }}
            className={`flex-1 py-2 font-mono text-xs uppercase font-bold text-center border-b-2 cursor-pointer transition-colors ${
              activeTab === 'block' ? 'border-black bg-white text-black' : 'border-transparent text-black/60 hover:text-black'
            }`}
          >
            <Ban className="w-3.5 h-3.5 inline mr-1.5" />
            Block Practitioner
          </button>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-600 p-2.5 mb-4 text-xs font-mono text-red-800 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        {successMessage && (
          <div className="bg-green-50 border border-green-700 p-3 mb-4 text-xs font-mono text-green-900 flex items-center gap-2">
            <CheckCircle className="w-4 h-4 shrink-0 text-green-700" />
            <span>{successMessage}</span>
          </div>
        )}

        {!successMessage && activeTab === 'report' && (
          <form onSubmit={handleReport} className="space-y-4">
            <div>
              <label className="block font-mono text-[10px] uppercase font-bold text-black/70 mb-1">
                Reason for Report
              </label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full bg-white border border-black p-2 font-mono text-xs focus:outline-hidden"
              >
                <option value="Harassment or inappropriate conduct">Harassment or inappropriate conduct</option>
                <option value="Intellectual property theft or appropriation">Intellectual property theft or appropriation</option>
                <option value="Commercial spam, advertising, or solicitation">Commercial spam, advertising, or solicitation</option>
                <option value="Impersonation or deceptive credentials">Impersonation or deceptive credentials</option>
                <option value="Breach of creative integrity or bad-faith disruption">Breach of creative integrity or bad-faith disruption</option>
              </select>
            </div>

            <div>
              <label className="block font-mono text-[10px] uppercase font-bold text-black/70 mb-1">
                Additional Details (Optional)
              </label>
              <textarea
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                rows={3}
                placeholder="Provide specific context or links to assist the curation review..."
                className="w-full bg-white border border-black p-2 font-mono text-xs focus:outline-hidden resize-none"
              />
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-black bg-white hover:bg-black/5 font-mono text-xs uppercase font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 bg-black text-white hover:bg-black/80 font-mono text-xs uppercase font-bold cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        )}

        {!successMessage && activeTab === 'block' && (
          <div className="space-y-4">
            <p className="font-fun text-xs text-black/80 leading-relaxed bg-white p-3 border border-black/20">
              Blocking <strong>{targetUserName}</strong> will immediately remove them from your Human Map discovery,
              sever any existing connection, and prevent them from viewing your creative dossier or sending you collaboration inquiries.
            </p>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-black bg-white hover:bg-black/5 font-mono text-xs uppercase font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBlock}
                disabled={submitting}
                className="px-4 py-2 bg-red-700 text-white hover:bg-red-800 font-mono text-xs uppercase font-bold cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                <Ban className="w-3.5 h-3.5" />
                {submitting ? 'Blocking...' : 'Confirm Block'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
