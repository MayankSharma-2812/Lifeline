/**
 * @module EligibilityScreen.tsx
 * @description RAG-powered blood-donor eligibility assistant grounded in official Indian NBTC/CDSCO guidelines.
 */
import React, { useState } from 'react';
import { BookOpen, Send, ExternalLink, ArrowLeft, Loader2, ShieldCheck, AlertCircle } from 'lucide-react';
import { askEligibilityApi, EligibilitySource } from '../lib/api';

const SAMPLE_QUESTIONS = [
  'What is the minimum age and weight to donate blood?',
  'Can I donate blood if I got a tattoo 6 months ago?',
  'What is the minimum hemoglobin level required?',
  'How many days should women wait between whole-blood donations?',
];

export interface EligibilityScreenProps {
  onBack: () => void;
}

export const EligibilityScreen: React.FC<EligibilityScreenProps> = ({ onBack }) => {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    answer: string;
    sources: EligibilitySource[];
    relevant: boolean;
  } | null>(null);

  const submitQuestion = async (q: string) => {
    const trimmed = q.trim();
    if (trimmed.length < 3) {
      setError('Please enter at least 3 characters.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await askEligibilityApi(trimmed);
      setResult(data);
    } catch (err: any) {
      const msg =
        err?.response?.data?.error ||
        err?.response?.data?.errors?.[0]?.msg ||
        'Unable to reach the eligibility assistant right now.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitQuestion(question);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <button
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-medium text-secondary dark:text-slate-400 hover:text-primary dark:hover:text-rose-400 mb-6 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back
      </button>

      <div className="bg-white dark:bg-[#161e38] rounded-2xl border border-outline-variant dark:border-[#2e3a59] p-6 md:p-8 shadow-sm">
        <div className="flex items-start gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-primary-container/10 dark:bg-rose-500/20 flex items-center justify-center text-primary dark:text-rose-400 shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-on-surface dark:text-white">
              Blood-Donor Eligibility Assistant
            </h1>
            <p className="text-sm text-secondary dark:text-slate-400 mt-1">
              Answers grounded in official Indian NBTC &amp; CDSCO guidelines via vector retrieval.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="flex gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about age, weight, hemoglobin, tattoos, vaccines, intervals..."
              maxLength={500}
              className="flex-1 rounded-xl border border-outline-variant dark:border-[#2e3a59] bg-surface-container-low dark:bg-[#0f1629] px-4 py-3 text-sm text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl bg-primary hover:bg-primary/90 disabled:opacity-50 text-white font-semibold px-5 py-3 text-sm transition-colors"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Ask
            </button>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {SAMPLE_QUESTIONS.map((sample) => (
              <button
                key={sample}
                type="button"
                disabled={loading}
                onClick={() => {
                  setQuestion(sample);
                  submitQuestion(sample);
                }}
                className="text-xs px-3 py-1.5 rounded-full bg-surface-container-low dark:bg-[#1c2541] hover:bg-primary-container/10 dark:hover:bg-rose-500/10 text-secondary dark:text-slate-300 border border-outline-variant dark:border-[#2e3a59] transition-colors text-left"
              >
                {sample}
              </button>
            ))}
          </div>
        </form>

        {error && (
          <div className="mt-6 flex items-start gap-2.5 rounded-xl bg-error-container/20 dark:bg-rose-950/40 border border-error/30 p-4 text-sm text-error dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <div className="mt-6 space-y-4">
            <div className="rounded-xl bg-surface-container-low dark:bg-[#0f1629] border border-outline-variant dark:border-[#2e3a59] p-5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary dark:text-rose-400 mb-2">
                <ShieldCheck className="w-4 h-4" />
                {result.relevant ? 'Guideline-Grounded Answer' : 'No Matching Guideline Found'}
              </div>
              <p className="text-sm leading-relaxed text-on-surface dark:text-slate-200 whitespace-pre-line">
                {result.answer}
              </p>
            </div>

            {result.sources.length > 0 && (
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-secondary dark:text-slate-400 mb-2">
                  Official Sources Retrieved ({result.sources.length})
                </h2>
                <div className="space-y-2">
                  {result.sources.map((src) => (
                    <a
                      key={src.chunkId}
                      href={src.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 rounded-xl border border-outline-variant dark:border-[#2e3a59] px-4 py-3 hover:border-primary/50 transition-colors"
                    >
                      <div>
                        <div className="text-sm font-medium text-on-surface dark:text-white">
                          {src.title}
                        </div>
                        <div className="text-xs text-secondary dark:text-slate-400">
                          {src.sourceName} • Similarity {(src.score * 100).toFixed(0)}%
                        </div>
                      </div>
                      <ExternalLink className="w-4 h-4 text-secondary dark:text-slate-400 shrink-0" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
