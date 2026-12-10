import React, { useState, useEffect } from 'react';

export const WebFolioBar: React.FC = () => {
  const [formattedDate, setFormattedDate] = useState('');

  useEffect(() => {
    const updateDate = () => {
      const now = new Date();
      const dateStr = now.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: '2-digit',
        year: 'numeric',
      }).toUpperCase();
      const timeStr = now.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
      setFormattedDate(`${dateStr} · ${timeStr} GMT`);
    };

    updateDate();
    const interval = setInterval(updateDate, 30000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="w-full bg-[#141414] text-[#fbf6f0]/80 border-b border-black/20 px-4 sm:px-6 py-1.5 flex items-center justify-between font-mono text-[10px] tracking-[0.14em] uppercase select-none">
      {/* Left Edition Notice */}
      <div className="flex items-center gap-3">
        <span className="font-semibold text-white">
          Windervale
        </span>
        <span className="hidden lg:inline text-white/45">
          &middot; Est. 2026 &middot; Independent Praxis
        </span>
      </div>

      {/* Right Live Frequency & Clock */}
      <div className="flex items-center gap-3">
        <span className="flex items-center gap-1.5 text-white/75">
          <span className="w-1.5 h-1.5 bg-[#4ade80] rounded-full" />
          <span>Online</span>
        </span>
        <span className="hidden xl:inline text-white/30">&middot;</span>
        <span className="hidden xl:inline text-white/55 font-mono">
          {formattedDate}
        </span>
      </div>
    </div>
  );
};
