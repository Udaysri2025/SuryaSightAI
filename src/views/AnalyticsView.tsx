import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DatasetRecord, EvaluationRecord } from '../shared/types';

interface AnalyticsPayload {
  summary: {
    totalEvaluations: number;
    exactMatchAccuracy: number;
    numericalAccuracy: number;
    localizationAccuracy: number;
    invalidResponseRate: number;
    avgLatencyMs: number;
    expectedCalibrationError?: number;
  };
  modelWise: Array<{
    modelId: string;
    isDemo: boolean;
    total: number;
    accuracy: number;
    invalidRate: number;
    avgLatencyMs: number;
  }>;
  difficultyWise: Array<{ difficulty: string; total: number; correct: number; accuracy: number }>;
  categoryWise: Array<{ category: string; total: number; correct: number; accuracy: number }>;
  failureDistribution: Array<{ key: string; label: string; count: number }>;
  conditionWise: Array<{ condition: string; total: number; accuracy: number }>;
  calibrationBuckets?: Array<{
    bucket: string;
    count: number;
    avgConfidencePct: number;
    empiricalAccuracyPct: number;
  }>;
  confusionPairs: Array<{ expected: string; predicted: string; count: number }>;
  history: EvaluationRecord[];
}

interface AnalyticsViewProps {
  datasets: DatasetRecord[];
  models: Array<{ id: string; label: string }>;
}

const TOOLTIP_STYLE = {
  backgroundColor: '#FFFFFF',
  border: '1px solid #EAD9C8',
  borderRadius: '8px',
  color: '#1E1612',
  fontSize: '12px',
  boxShadow: '0 4px 12px rgba(30, 22, 18, 0.08)',
};

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({ datasets, models }) => {
  const [datasetId, setDatasetId] = useState<string>('');
  const [modelId, setModelId] = useState<string>('');
  const [includeDemo, setIncludeDemo] = useState<boolean>(true);
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (datasetId) params.set('datasetId', datasetId);
        if (modelId) params.set('modelId', modelId);
        params.set('includeDemo', String(includeDemo));
        if (dateFrom) params.set('dateFrom', dateFrom);
        if (dateTo) params.set('dateTo', dateTo);

        const res = await fetch(`/api/analytics?${params.toString()}`);
        if (res.ok && active) {
          setData((await res.json()) as AnalyticsPayload);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [datasetId, modelId, includeDemo, dateFrom, dateTo]);

  const s = data?.summary || {
    totalEvaluations: 0,
    exactMatchAccuracy: 0,
    numericalAccuracy: 0,
    localizationAccuracy: 0,
    invalidResponseRate: 0,
    avgLatencyMs: 0,
    expectedCalibrationError: 0,
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[#EFE0D0] pb-5">
        <h1 className="text-2xl font-bold tracking-tight text-[#1E1612]">Analytics & Error Analysis</h1>
        <p className="mt-1 text-sm text-[#6E5C52]">
          Empirical accuracy, confidence calibration (ECE), confusion pairs, and failure pattern breakdown computed exclusively from stored evaluations.
        </p>
      </div>

      {/* Filter Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 rounded-xl border border-[#EAD9C8] bg-white p-4 items-center">
        <select
          value={datasetId}
          onChange={(e) => setDatasetId(e.target.value)}
          className="rounded-lg border border-[#E6D4C2] bg-[#FFFBF7] px-2.5 py-1.5 text-xs text-[#1E1612]"
        >
          <option value="">All Datasets</option>
          {datasets.map((d) => (
            <option key={d.datasetId} value={d.datasetId}>
              {d.name}
            </option>
          ))}
        </select>

        <select
          value={modelId}
          onChange={(e) => setModelId(e.target.value)}
          className="rounded-lg border border-[#E6D4C2] bg-[#FFFBF7] px-2.5 py-1.5 text-xs text-[#1E1612]"
        >
          <option value="">All Models</option>
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>

        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          aria-label="Start date"
          className="rounded-lg border border-[#E6D4C2] bg-[#FFFBF7] px-2.5 py-1.5 text-xs text-[#1E1612] font-mono"
        />

        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          aria-label="End date"
          className="rounded-lg border border-[#E6D4C2] bg-[#FFFBF7] px-2.5 py-1.5 text-xs text-[#1E1612] font-mono"
        />

        <label className="flex items-center gap-2 text-xs text-[#3B2E26] cursor-pointer">
          <input
            type="checkbox"
            checked={includeDemo}
            onChange={(e) => setIncludeDemo(e.target.checked)}
            className="accent-[#D9480F]"
          />
          Include Demo Baseline Runs
        </label>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {[
          { label: 'Evaluations', value: s.totalEvaluations },
          { label: 'Exact Match Acc', value: `${s.exactMatchAccuracy}%` },
          { label: 'Numerical Acc', value: `${s.numericalAccuracy}%` },
          { label: 'Localization Acc', value: `${s.localizationAccuracy}%` },
          { label: 'Calibration Error (ECE)', value: `${s.expectedCalibrationError ?? 0}%` },
          { label: 'Invalid / Error Rate', value: `${s.invalidResponseRate}%` },
          { label: 'Avg Response Time', value: `${s.avgLatencyMs} ms` },
        ].map((m) => (
          <div key={m.label} className="rounded-xl border border-[#EAD9C8] bg-white px-4 py-3">
            <div className="text-xs text-[#6E5C52] truncate">{m.label}</div>
            <div className="mt-1 text-xl font-bold font-mono tabular-nums text-[#1E1612]">
              {loading ? '—' : m.value}
            </div>
          </div>
        ))}
      </div>

      {s.totalEvaluations === 0 && !loading ? (
        <div className="rounded-xl border border-[#EAD9C8] bg-white p-8 text-center text-xs text-[#8A776B]">
          No evaluation records match these filters. Run evaluations in the Model Evaluation Lab to populate empirical
          charts and error analysis.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-[#EAD9C8] bg-white p-5">
              <h2 className="text-sm font-bold text-[#1E1612] mb-3">1. Model-wise Accuracy Comparison (%)</h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.modelWise || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F3E6D8" vertical={false} />
                    <XAxis dataKey="modelId" stroke="#4A3A30" fontSize={11} />
                    <YAxis stroke="#7D6A5E" fontSize={11} domain={[0, 100]} unit="%" />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="accuracy" name="Accuracy %" fill="#EA580C" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-[#EAD9C8] bg-white p-5">
              <h2 className="text-sm font-bold text-[#1E1612] mb-3">2. Average Response Latency (ms)</h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.modelWise || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F3E6D8" vertical={false} />
                    <XAxis dataKey="modelId" stroke="#4A3A30" fontSize={11} />
                    <YAxis stroke="#7D6A5E" fontSize={11} unit="ms" />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="avgLatencyMs" name="Latency (ms)" fill="#EAB308" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-[#EAD9C8] bg-white p-5">
              <h2 className="text-sm font-bold text-[#1E1612] mb-3">3. Difficulty-wise Accuracy (%)</h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.difficultyWise || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F3E6D8" vertical={false} />
                    <XAxis dataKey="difficulty" stroke="#4A3A30" fontSize={11} />
                    <YAxis stroke="#7D6A5E" fontSize={11} domain={[0, 100]} unit="%" />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="accuracy" name="Accuracy %" fill="#FB7185" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-[#EAD9C8] bg-white p-5">
              <h2 className="text-sm font-bold text-[#1E1612] mb-3">4. Category-wise Performance (%)</h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.categoryWise || []} layout="vertical" margin={{ left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F3E6D8" horizontal={false} />
                    <XAxis type="number" stroke="#7D6A5E" fontSize={11} domain={[0, 100]} unit="%" />
                    <YAxis type="category" dataKey="category" stroke="#4A3A30" fontSize={11} width={140} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="accuracy" name="Accuracy %" fill="#F97316" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-[#EAD9C8] bg-white p-5">
              <h2 className="text-sm font-bold text-[#1E1612] mb-3">5. Failure Pattern Distribution</h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.failureDistribution || []} layout="vertical" margin={{ left: 30 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F3E6D8" horizontal={false} />
                    <XAxis type="number" stroke="#7D6A5E" fontSize={11} allowDecimals={false} />
                    <YAxis type="category" dataKey="label" stroke="#4A3A30" fontSize={11} width={165} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="count" name="Failures" fill="#F43F5E" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-[#EAD9C8] bg-white p-5">
              <h2 className="text-sm font-bold text-[#1E1612] mb-3">6. Accuracy Across Visual Conditions (%)</h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.conditionWise || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F3E6D8" vertical={false} />
                    <XAxis dataKey="condition" stroke="#4A3A30" fontSize={10} />
                    <YAxis stroke="#7D6A5E" fontSize={11} domain={[0, 100]} unit="%" />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="accuracy" name="Accuracy %" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* 7. Self-Reported Confidence vs Empirical Accuracy Calibration */}
          <div className="rounded-xl border border-[#EAD9C8] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-sm font-bold text-[#1E1612]">
                  7. Self-Reported Confidence vs. Empirical Accuracy Calibration
                </h2>
                <p className="text-xs text-[#6E5C52]">
                  Exposes model overconfidence when self-reported confidence exceeds observed accuracy (ECE:{' '}
                  {s.expectedCalibrationError ?? 0}%).
                </p>
              </div>
            </div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.calibrationBuckets || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F3E6D8" vertical={false} />
                  <XAxis dataKey="bucket" stroke="#4A3A30" fontSize={11} />
                  <YAxis stroke="#7D6A5E" fontSize={11} domain={[0, 100]} unit="%" />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="avgConfidencePct" name="Self-Reported Confidence %" fill="#EAB308" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="empiricalAccuracyPct" name="Empirical Accuracy %" fill="#D9480F" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-[#EAD9C8] bg-white p-5">
            <h2 className="text-sm font-bold text-[#1E1612] mb-3">
              8. Answer Alignment & Confusion Pairs (Top Observed Expected vs Predicted)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#EAD9C8] text-[#7D6A5E]">
                  <tr>
                    <th className="py-2 pr-4 font-semibold">Reference Answer</th>
                    <th className="py-2 pr-4 font-semibold">Model Predicted Answer</th>
                    <th className="py-2 pr-4 font-semibold">Match</th>
                    <th className="py-2 text-right font-semibold">Observed Count</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F5E8DA]">
                  {(data?.confusionPairs || []).map((row, idx) => {
                    const matched = row.expected === row.predicted;
                    return (
                      <tr key={`${row.expected}_${row.predicted}_${idx}`}>
                        <td className="py-2 pr-4 font-mono font-semibold text-[#15803D]">{row.expected}</td>
                        <td className="py-2 pr-4 font-mono text-[#1E1612]">{row.predicted}</td>
                        <td className={`py-2 pr-4 font-semibold ${matched ? 'text-[#15803D]' : 'text-[#BE123C]'}`}>
                          {matched ? 'Exact Match' : 'Mismatch'}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums text-[#4A3A30]">{row.count}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
