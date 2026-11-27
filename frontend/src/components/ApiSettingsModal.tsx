"use client";

import { useState } from "react";
import { Server, X } from "lucide-react";
import { getApiBaseUrl, getDefaultApiUrl, setApiBaseUrl } from "@/lib/api";

interface ApiSettingsModalProps {
  onClose: () => void;
  onSaved: () => void;
}

export function ApiSettingsModal({ onClose, onSaved }: ApiSettingsModalProps) {
  const [url, setUrl] = useState(getApiBaseUrl());

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setApiBaseUrl(url);
    onSaved();
    onClose();
  }

  function handleReset() {
    const def = getDefaultApiUrl();
    setUrl(def);
    setApiBaseUrl("");
    onSaved();
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-slate-100 p-2 text-slate-700">
              <Server className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                FastAPI Backend Connection
              </h3>
              <p className="text-xs text-slate-500">
                GitHub Pages serves this static Next.js app; point it to your FastAPI server.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 p-6">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              FastAPI Base URL
            </label>
            <input
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://your-fastapi-service.onrender.com"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
            <p className="mt-1.5 text-xs text-slate-500">
              Default from build env (<code className="rounded bg-slate-100 px-1">NEXT_PUBLIC_API_URL</code>):{" "}
              <span className="font-mono">{getDefaultApiUrl()}</span>
            </p>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={handleReset}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              Reset to default
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Save & Reconnect
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
