'use client';

import React from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';

interface Props {
  isOpen: boolean;
  title: string;
  description: string;
  details?: string[];
  actionLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  isProcessing?: boolean;
}

export default function WorkspaceConfirmationModal({
  isOpen,
  title,
  description,
  details,
  actionLabel = 'Confirm & Proceed',
  onConfirm,
  onCancel,
  isProcessing = false,
}: Props) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
      <div className="bg-zinc-900 border border-zinc-700/80 rounded-2xl max-w-lg w-full p-6 shadow-2xl text-zinc-100 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-white tracking-tight">{title}</h3>
              <p className="text-xs text-zinc-400">Google Workspace Permission Check</p>
            </div>
          </div>
          <button
            onClick={onCancel}
            disabled={isProcessing}
            className="text-zinc-400 hover:text-white p-1 rounded-lg hover:bg-zinc-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-zinc-300 leading-relaxed mb-4">{description}</p>

        {details && details.length > 0 && (
          <div className="bg-zinc-950/60 border border-zinc-800/80 rounded-xl p-3 mb-5 space-y-2">
            <div className="text-xs font-medium text-zinc-400 uppercase tracking-wider">Operation Details</div>
            {details.map((detail, idx) => (
              <div key={idx} className="flex items-start gap-2 text-xs text-zinc-300">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                <span>{detail}</span>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-zinc-800">
          <button
            type="button"
            onClick={onCancel}
            disabled={isProcessing}
            className="px-4 py-2 text-sm text-zinc-300 hover:text-white bg-zinc-800/80 hover:bg-zinc-700 rounded-xl transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isProcessing}
            className="px-5 py-2 text-sm font-medium text-black bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 rounded-xl transition shadow-lg shadow-emerald-500/20 flex items-center gap-2 cursor-pointer"
          >
            {isProcessing ? (
              <>
                <span className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                Processing...
              </>
            ) : (
              actionLabel
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
