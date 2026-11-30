import React, { useState } from 'react';
import { IpSlipSheet } from '../../../types';
import {
  ShieldCheck,
  Printer,
  Download,
  Copy,
  Check,
  X,
  FileCheck,
  Lock,
  Globe,
  Award,
  Sparkles,
  ExternalLink,
  QrCode
} from 'lucide-react';

interface SlipSheetModalProps {
  slipSheet: IpSlipSheet;
  projectTitle?: string;
  onClose: () => void;
}

export const SlipSheetModal: React.FC<SlipSheetModalProps> = ({
  slipSheet,
  projectTitle = 'WINDERVALE PROJECT',
  onClose
}) => {
  const [copiedFingerprint, setCopiedFingerprint] = useState(false);
  const [copiedSerial, setCopiedSerial] = useState(false);

  const handleCopyFingerprint = () => {
    navigator.clipboard.writeText(slipSheet.fingerprint_sha256);
    setCopiedFingerprint(true);
    setTimeout(() => setCopiedFingerprint(false), 2000);
  };

  const handleCopySerial = () => {
    navigator.clipboard.writeText(slipSheet.serial_number);
    setCopiedSerial(true);
    setTimeout(() => setCopiedSerial(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadMarkdown = () => {
    let md = `# WINDERVALE STUDIO ATELIER\n`;
    md += `## OFFICIAL INTELLECTUAL PROPERTY SLIP SHEET & PROVENANCE CERTIFICATE\n\n`;
    md += `======================================================================\n`;
    md += `SERIAL NUMBER:            ${slipSheet.serial_number}\n`;
    md += `REGISTRATION TIMESTAMP:   ${slipSheet.timestamp_iso} (UTC)\n`;
    md += `EPOCH MILLISECONDS:       ${slipSheet.timestamp_epoch}\n`;
    md += `VERIFICATION STATUS:      ${slipSheet.verification_status.toUpperCase()} / CRYPTOGRAPHICALLY TIME-STAMPED\n`;
    md += `======================================================================\n\n`;
    md += `### 1. WORK IDENTIFICATION\n`;
    md += `- Work Title:             ${slipSheet.title}\n`;
    md += `- Creative Asset Type:    ${slipSheet.asset_type}\n`;
    md += `- Associated Project:     ${projectTitle}\n`;
    if (slipSheet.file_name) md += `- Registered File:        ${slipSheet.file_name} (${slipSheet.file_size || 'N/A'})\n`;
    md += `\n### 2. AUTHORSHIP & CHAIN OF TITLE\n`;
    md += `- Originating Creator:    ${slipSheet.creator_name} (${slipSheet.creator_role || 'Creator'})\n`;
    md += `- Declared Ownership:     ${slipSheet.ownership_percentage}%\n`;
    md += `- Registered Territory:   ${slipSheet.territory || 'Worldwide'}\n`;
    md += `- Exclusivity:            ${slipSheet.exclusivity || 'exclusive'}\n`;
    md += `- Permitted Uses:         ${(slipSheet.permitted_uses || []).join(', ')}\n`;
    md += `\n### 3. CRYPTOGRAPHIC PROVENANCE DIGEST\n`;
    md += `- Algorithm:              SHA-256 (FIPS 180-4)\n`;
    md += `- SHA-256 Fingerprint:    ${slipSheet.fingerprint_sha256}\n`;
    md += `\n### 4. LEGAL RESERVATION & COVENANT\n`;
    md += `${slipSheet.legal_covenant}\n\n`;
    md += `----------------------------------------------------------------------\n`;
    md += `Issued by Windervale Autonomous Creative OS Provenance Register\n`;
    md += `Verification Registry: /api/workspace/verify-slip-sheet/${slipSheet.serial_number}\n`;

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `SLIP_SHEET_${slipSheet.serial_number}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const formattedDate = new Date(slipSheet.timestamp_iso).toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const formattedTime = new Date(slipSheet.timestamp_iso).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZoneName: 'short'
  });

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      {/* Container */}
      <div className="w-full max-w-4xl bg-[#FFFDF9] border-[3px] border-black p-4 sm:p-8 shadow-[8px_8px_0px_#000] my-auto space-y-6 relative max-h-[92vh] flex flex-col">
        {/* Screen Controls Header (Hidden in Print) */}
        <div className="flex items-center justify-between border-b-[2px] border-black pb-3 print:hidden shrink-0">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 bg-[#722F37] text-white font-mono text-[10px] uppercase font-bold tracking-wider">
              OFFICIAL IP CERTIFICATE
            </span>
            <span className="font-mono text-xs text-black font-bold hidden sm:inline">
              SLIP SHEET &bull; {slipSheet.serial_number}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-3 py-1.5 bg-white hover:bg-black hover:text-white border border-black font-mono text-xs uppercase font-bold text-black flex items-center gap-1.5 cursor-pointer transition-colors shadow-[1px_1px_0px_#000]"
              title="Print official physical slip sheet or save as PDF"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>PRINT / PDF</span>
            </button>

            <button
              onClick={handleDownloadMarkdown}
              className="px-3 py-1.5 bg-white hover:bg-black hover:text-white border border-black font-mono text-xs uppercase font-bold text-black flex items-center gap-1.5 cursor-pointer transition-colors shadow-[1px_1px_0px_#000]"
              title="Download Slip Sheet as Markdown (.md)"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">DOWNLOAD (.MD)</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 bg-black text-white hover:bg-zinc-800 border border-black cursor-pointer transition-colors"
              title="Close Certificate"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Certificate Body */}
        <div className="flex-1 overflow-y-auto space-y-6 pr-1 print:p-0 print:overflow-visible">
          {/* Header Box */}
          <div className="border-[2px] border-black p-6 bg-[#fbf6f0] text-center space-y-2 relative">
            <div className="flex items-center justify-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-black font-bold">
              <span>WINDERVALE STUDIO ATELIER</span>
              <span>&bull;</span>
              <span>AUTONOMOUS CREATIVE OS</span>
            </div>

            <h1 className="font-display font-black text-2xl sm:text-3xl text-black tracking-tight uppercase">
              INTELLECTUAL PROPERTY SLIP SHEET
            </h1>

            <p className="font-serif italic text-xs sm:text-sm text-black/75 max-w-xl mx-auto">
              Formal Certificate of Origin, Time-Stamped Prior-Art Deposit &amp; Chain-of-Title Provenance
            </p>

            {/* Seal / Badge */}
            <div className="pt-2 flex items-center justify-center gap-3">
              <span className="px-3 py-1 bg-black text-white font-mono text-[10px] uppercase font-bold tracking-widest border border-black flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>SEALED &bull; CRYPTOGRAPHICALLY REGISTERED</span>
              </span>
            </div>
          </div>

          {/* Certificate Identification Bar */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 border-[2px] border-black p-4 bg-white font-mono text-xs">
            <div>
              <span className="text-[10px] text-black/50 uppercase font-bold block">
                CERTIFICATE SERIAL NO.
              </span>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="font-bold text-black text-sm">{slipSheet.serial_number}</span>
                <button
                  onClick={handleCopySerial}
                  className="p-1 hover:bg-black hover:text-white transition-colors cursor-pointer print:hidden"
                  title="Copy Serial Number"
                >
                  {copiedSerial ? <Check className="w-3 h-3 text-green-700" /> : <Copy className="w-3 h-3 text-black/60" />}
                </button>
              </div>
            </div>

            <div>
              <span className="text-[10px] text-black/50 uppercase font-bold block">
                REGISTRATION TIMESTAMP (UTC)
              </span>
              <span className="font-bold text-black block mt-0.5">
                {slipSheet.timestamp_iso}
              </span>
              <span className="text-[9px] text-black/60 block">
                {formattedDate} &bull; {formattedTime}
              </span>
            </div>

            <div>
              <span className="text-[10px] text-black/50 uppercase font-bold block">
                EPOCH TIME &amp; REGISTRY
              </span>
              <span className="font-bold text-black block mt-0.5">
                {slipSheet.timestamp_epoch} ms
              </span>
              <span className="text-[9px] text-black/60 block">
                Windervale Primary IP Register
              </span>
            </div>
          </div>

          {/* Two-Column Specifications & Authorship */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Left: Work Specifications */}
            <div className="border-[2px] border-black p-5 bg-white space-y-3">
              <div className="flex items-center gap-2 border-b border-black/20 pb-2">
                <FileCheck className="w-4 h-4 text-[#722F37]" />
                <h3 className="font-arthouse font-bold text-xs uppercase tracking-wider text-black">
                  01 &bull; WORK SPECIFICATIONS
                </h3>
              </div>

              <div className="space-y-2 text-xs font-serif">
                <div>
                  <span className="font-mono text-[10px] uppercase text-black/60 font-bold block">Title of Creative Work:</span>
                  <span className="font-display font-bold text-base text-black">{slipSheet.title}</span>
                </div>

                <div>
                  <span className="font-mono text-[10px] uppercase text-black/60 font-bold block">Project Association:</span>
                  <span className="text-black font-medium">{projectTitle}</span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <span className="font-mono text-[10px] uppercase text-black/60 font-bold block">Asset Classification:</span>
                    <span className="px-2 py-0.5 bg-[#fbf6f0] border border-black/20 text-black font-mono text-[10px] uppercase font-bold inline-block mt-0.5">
                      {slipSheet.asset_type}
                    </span>
                  </div>

                  <div>
                    <span className="font-mono text-[10px] uppercase text-black/60 font-bold block">Originating Module:</span>
                    <span className="px-2 py-0.5 bg-black text-white font-mono text-[10px] uppercase font-bold inline-block mt-0.5">
                      {slipSheet.source_module.toUpperCase()}
                    </span>
                  </div>
                </div>

                {slipSheet.file_name && (
                  <div className="pt-1">
                    <span className="font-mono text-[10px] uppercase text-black/60 font-bold block">Fingerprinted File:</span>
                    <span className="font-mono text-xs text-black font-bold break-all">
                      {slipSheet.file_name} {slipSheet.file_size ? `(${slipSheet.file_size})` : ''}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Right: Authorship & Chain of Title */}
            <div className="border-[2px] border-black p-5 bg-white space-y-3">
              <div className="flex items-center gap-2 border-b border-black/20 pb-2">
                <Award className="w-4 h-4 text-[#722F37]" />
                <h3 className="font-arthouse font-bold text-xs uppercase tracking-wider text-black">
                  02 &bull; AUTHORSHIP &amp; CHAIN OF TITLE
                </h3>
              </div>

              <div className="space-y-2 text-xs font-serif">
                <div>
                  <span className="font-mono text-[10px] uppercase text-black/60 font-bold block">Originating Creator:</span>
                  <span className="font-display font-bold text-base text-black">{slipSheet.creator_name}</span>
                  <span className="font-mono text-[10px] text-black/60 block">{slipSheet.creator_role || 'Creator / Rights Holder'}</span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <span className="font-mono text-[10px] uppercase text-black/60 font-bold block">Declared Equity Share:</span>
                    <span className="font-mono font-bold text-base text-[#722F37]">
                      {slipSheet.ownership_percentage}%
                    </span>
                  </div>

                  <div>
                    <span className="font-mono text-[10px] uppercase text-black/60 font-bold block">Exclusivity Status:</span>
                    <span className="font-mono text-xs text-black uppercase font-bold">
                      {slipSheet.exclusivity || 'Exclusive'}
                    </span>
                  </div>
                </div>

                <div>
                  <span className="font-mono text-[10px] uppercase text-black/60 font-bold block">Protected Territory:</span>
                  <span className="font-mono text-xs text-black font-medium">{slipSheet.territory || 'Worldwide'}</span>
                </div>

                <div>
                  <span className="font-mono text-[10px] uppercase text-black/60 font-bold block mb-1">Permitted Usages:</span>
                  <div className="flex flex-wrap gap-1">
                    {(slipSheet.permitted_uses || []).map((perm, idx) => (
                      <span
                        key={idx}
                        className="px-1.5 py-0.5 bg-[#fbf6f0] border border-black/20 font-mono text-[9px] uppercase font-bold text-black"
                      >
                        {perm}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Cryptographic SHA-256 Provenance Digest Block */}
          <div className="border-[2px] border-black p-5 bg-[#FFFDF9] space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-black" />
                <h3 className="font-arthouse font-bold text-xs uppercase tracking-wider text-black">
                  03 &bull; CRYPTOGRAPHIC DIGITAL DIGEST &bull; SHA-256
                </h3>
              </div>

              <span className="font-mono text-[9px] uppercase font-bold text-green-800 bg-green-50 px-2 py-0.5 border border-green-700">
                FIPS 180-4 VERIFIED
              </span>
            </div>

            <div className="p-3 bg-black text-white font-mono text-xs break-all flex items-center justify-between gap-3 shadow-[2px_2px_0px_#722F37]">
              <span>{slipSheet.fingerprint_sha256}</span>
              <button
                onClick={handleCopyFingerprint}
                className="shrink-0 p-1.5 bg-zinc-800 hover:bg-zinc-700 text-white border border-white/20 transition-colors cursor-pointer print:hidden"
                title="Copy SHA-256 Hash"
              >
                {copiedFingerprint ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>

            <p className="font-mono text-[9px] text-black/60 italic">
              Deterministic digital digest calculated over canonical creative metadata, author declarations, and associated payload timestamps.
            </p>
          </div>

          {/* Legal Covenant & Submission Protection Notice */}
          <div className="border-[2px] border-black p-5 bg-white space-y-2">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-black" />
              <h3 className="font-arthouse font-bold text-xs uppercase tracking-wider text-black">
                04 &bull; PRIOR-ART &amp; INTERNATIONAL COPYRIGHT COVENANT
              </h3>
            </div>

            <p className="font-serif text-xs text-black/85 leading-relaxed bg-[#fbf6f0] p-3 border border-black/15 italic">
              &ldquo;{slipSheet.legal_covenant}&rdquo;
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-black/15 font-mono text-[9px] text-black/60">
              <div>
                <span className="font-bold text-black uppercase block">Treaty Governance:</span>
                <span>Berne Convention for the Protection of Literary and Artistic Works &bull; WIPO Copyright Treaty</span>
              </div>
              <div>
                <span className="font-bold text-black uppercase block">Registry Verifier:</span>
                <span className="break-all">/api/workspace/verify-slip-sheet/{slipSheet.serial_number}</span>
              </div>
            </div>
          </div>

          {/* Official Sign-off & Seal Footer */}
          <div className="border-t-[2px] border-black pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 font-mono text-[9px] text-black/70">
            <div>
              <span>RECORD ID: {slipSheet.id}</span> &bull; <span>PROJECT ID: {slipSheet.project_id}</span>
            </div>
            <div className="text-right">
              <span>WINDERVALE CREATIVE OS &bull; AUTONOMOUS ATELIER INFRASTRUCTURE</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
