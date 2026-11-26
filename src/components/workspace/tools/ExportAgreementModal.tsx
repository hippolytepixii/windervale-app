import React from 'react';
import { X, Printer, Download, ScrollText, CheckCircle2 } from 'lucide-react';
import { AgreementItem, ProjectMember } from '../../../types';

interface ExportAgreementModalProps {
  agreement: AgreementItem;
  projectTitle: string;
  members: ProjectMember[];
  isOpen: boolean;
  onClose: () => void;
}

export const ExportAgreementModal: React.FC<ExportAgreementModalProps> = ({
  agreement,
  projectTitle,
  members,
  isOpen,
  onClose
}) => {
  if (!isOpen) return null;

  const signatures = agreement.signed_by || [];
  const isRatified = agreement.status === 'agreed' || signatures.length >= members.length;

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadText = () => {
    const textContent = `========================================================================
WINDERVALE STUDIO COVENANT & INTELLECTUAL PROPERTY CHARTER
========================================================================

PROJECT: ${projectTitle}
DOCUMENT: ${agreement.title}
DOCUMENT ID: ${agreement.id}
EFFECTIVE DATE: ${agreement.effective_date || 'Undated'}
RATIFICATION STATUS: ${isRatified ? 'RATIFIED & CONTRACTUALLY CONFIRMED' : 'OPEN / PENDING SIGNATURES'}

------------------------------------------------------------------------
PARTICIPANTS & COLLABORATORS:
------------------------------------------------------------------------
${(agreement.participants || []).map((p, i) => `${i + 1}. ${p}`).join('\n')}

------------------------------------------------------------------------
COVENANT TERMS & CO-AUTHORSHIP CLAUSES:
------------------------------------------------------------------------
${agreement.terms}

------------------------------------------------------------------------
EXECUTION & DIGITAL SIGNATURE AUDIT:
------------------------------------------------------------------------
${signatures.length > 0 ? signatures.map((s, idx) => `[${idx + 1}] SIGNATORY: ${s.name} (ID: ${s.user_id}) | SIGNED AT: ${s.signed_at} | CONSENT: CONFIRMED`).join('\n') : 'NO EXECUTED SIGNATURES LOGGED'}

========================================================================
Certified by Windervale Operating Environment
Colophon Archive Hash: wv-agr-${agreement.id.replace(/[^a-zA-Z0-9]/g, '')}
========================================================================`;

    const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `covenant_${agreement.id}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/70 backdrop-blur-xs">
      <div className="bg-white border-[2.5px] border-black w-full max-w-3xl max-h-[90vh] shadow-[4px_4px_0px_0px_#000] flex flex-col relative print:border-none print:shadow-none print:max-h-none print:w-full">
        {/* Modal Controls (Hidden when printing) */}
        <div className="p-4 border-b border-black flex items-center justify-between bg-[#fbf6f0] shrink-0 print:hidden">
          <div className="flex items-center gap-2">
            <ScrollText className="w-4 h-4 text-black" />
            <span className="font-mono text-xs uppercase font-bold tracking-wider text-black">
              EXPORT COVENANT DOCUMENT : {agreement.title}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-3 py-1.5 bg-black text-white hover:bg-black/80 font-mono text-xs uppercase font-bold cursor-pointer flex items-center gap-1.5"
              title="Print document or save as PDF"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
            <button
              onClick={handleDownloadText}
              className="px-3 py-1.5 bg-white border border-black hover:bg-black hover:text-white font-mono text-xs uppercase font-bold cursor-pointer flex items-center gap-1.5 transition-colors"
              title="Download text file"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Text</span>
            </button>
            <button
              onClick={onClose}
              className="p-1 hover:bg-black hover:text-white border border-black cursor-pointer transition-colors"
              title="Close export preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Broadsheet Legal Document */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-10 font-mono text-black space-y-6 bg-[#faf7f2] print:bg-white print:p-0 print:overflow-visible">
          {/* Masthead */}
          <div className="border-b-2 border-black pb-4 text-center space-y-1">
            <span className="text-[10px] uppercase tracking-widest text-black/60 block">
              WINDERVALE OPERATING ENVIRONMENT : LEGAL REGISTRY &amp; COVENANT CHARTER
            </span>
            <h1 className="font-fun font-black text-2xl uppercase tracking-tight text-black">
              {agreement.title}
            </h1>
            <div className="flex items-center justify-center gap-4 text-[10px] uppercase text-black/75 pt-1">
              <span>PROJECT: {projectTitle}</span>
              <span>&bull;</span>
              <span>DOC REF: {agreement.id}</span>
              <span>&bull;</span>
              <span>EFFECTIVE: {agreement.effective_date || 'UNDATED'}</span>
            </div>
          </div>

          {/* Status Badge */}
          <div className="flex items-center justify-between p-3 border border-black bg-white">
            <div className="text-xs">
              <span className="font-bold uppercase text-[10px] text-black/60 block">COVENANT RATIFICATION STATUS</span>
              <span className="font-bold text-sm">
                {isRatified ? 'RATIFIED & LEGALLY EFFECTIVE' : 'PENDING COLLABORATOR SIGNATURES'}
              </span>
            </div>
            {isRatified && (
              <span className="px-2 py-0.5 bg-black text-white text-[10px] uppercase font-bold">
                CONSENSUS CONFIRMED
              </span>
            )}
          </div>

          {/* Participants */}
          <div className="space-y-2">
            <span className="font-bold text-[10px] uppercase tracking-widest text-black/60 block border-b border-black/20 pb-1">
              01 : RECOGNISED CO-AUTHORS &amp; PARTICIPATING PRACTITIONERS
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {(agreement.participants || []).map((p, idx) => (
                <div key={idx} className="bg-white border border-black/30 p-2">
                  <span className="font-bold text-black">{p}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Covenant Terms */}
          <div className="space-y-2">
            <span className="font-bold text-[10px] uppercase tracking-widest text-black/60 block border-b border-black/20 pb-1">
              02 : MUTUAL COVENANTS &amp; IP CHARTER TERMS
            </span>
            <div className="bg-white border border-black p-4 text-xs font-fun leading-relaxed whitespace-pre-wrap">
              {agreement.terms}
            </div>
          </div>

          {/* Digital Signatures Ledger */}
          <div className="space-y-2">
            <span className="font-bold text-[10px] uppercase tracking-widest text-black/60 block border-b border-black/20 pb-1">
              03 : DIGITAL EXECUTION &amp; EVIDENCE OF CONSENT
            </span>
            {signatures.length > 0 ? (
              <div className="border border-black bg-white overflow-hidden text-xs">
                <table className="w-full text-left">
                  <thead className="bg-[#fbf6f0] border-b border-black text-[9px] uppercase font-bold">
                    <tr>
                      <th className="p-2 border-r border-black">Signatory</th>
                      <th className="p-2 border-r border-black">Account ID</th>
                      <th className="p-2 border-r border-black">Execution Timestamp</th>
                      <th className="p-2">Consent Audit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {signatures.map((sig, idx) => (
                      <tr key={idx} className="border-b border-black/10 last:border-b-0">
                        <td className="p-2 font-bold border-r border-black/20">{sig.name}</td>
                        <td className="p-2 font-mono text-[10px] text-black/70 border-r border-black/20">{sig.user_id}</td>
                        <td className="p-2 font-mono text-[10px] border-r border-black/20">{sig.signed_at}</td>
                        <td className="p-2 text-[10px] text-green-800 font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-green-700" />
                          <span>EXPLICITLY RATIFIED</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-3 bg-white border border-dashed border-black/40 text-xs text-black/50 text-center">
                No signatures executed yet.
              </div>
            )}
          </div>

          {/* Colophon Footer */}
          <div className="border-t-2 border-black pt-4 text-center text-[9px] uppercase text-black/50 space-y-0.5">
            <div>WINDERVALE OPERATING ENVIRONMENT &bull; AUTONOMOUS RIGHTS REGISTRY</div>
            <div>VERIFIED RECORD HASH: WV-COV-{agreement.id.toUpperCase()}</div>
          </div>
        </div>
      </div>
    </div>
  );
};
