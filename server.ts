import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  clearAllEvaluations,
  createDataset,
  deleteDataset,
  deleteImage,
  deleteTask,
  getActivityLogs,
  getImageById,
  getSettings,
  getTaskById,
  listDatasets,
  listEvaluations,
  listImages,
  listTasks,
  logActivity,
  renameDataset,
  saveEvaluation,
  saveImageRecord,
  saveTasksBatch,
  updateSettings,
  updateTaskValidation,
} from './server/db.ts';
import { generateDemoBaselineOutput, scoreModelResponse } from './server/evaluator.ts';
import { hasServerGeminiKey, runGeminiVisionEvaluation, SUPPORTED_MODELS } from './server/geminiService.ts';
import type {
  ChallengeCategory,
  DifficultyLevel,
  EvaluationRecord,
  SyntheticImageRecord,
  ValidationReport,
  VisualTask,
} from './src/shared/types.ts';

const PORT = 3000;

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '50mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiKeyConfigured: hasServerGeminiKey(),
      models: SUPPORTED_MODELS,
    });
  });

  app.get('/api/settings', (_req, res) => {
    res.json(getSettings());
  });

  app.post('/api/settings', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const patch: Record<string, unknown> = {};
    if (typeof body.workspaceName === 'string' && body.workspaceName.trim()) {
      patch.workspaceName = body.workspaceName.trim().slice(0, 80);
    }
    if (typeof body.defaultDatasetId === 'string') {
      patch.defaultDatasetId = body.defaultDatasetId;
    }
    if (typeof body.defaultModelId === 'string') {
      patch.defaultModelId = body.defaultModelId;
    }
    if (typeof body.defaultResolution === 'string') {
      patch.defaultResolution = body.defaultResolution;
    }
    if (typeof body.autoVerifyOnGenerate === 'boolean') {
      patch.autoVerifyOnGenerate = body.autoVerifyOnGenerate;
    }
    const updated = updateSettings(patch);
    res.json(updated);
  });

  app.get('/api/activity', (req, res) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
    res.json(getActivityLogs(limit));
  });

  app.get('/api/overview', (req, res) => {
    const datasetId = typeof req.query.datasetId === 'string' && req.query.datasetId ? req.query.datasetId : undefined;
    const images = listImages(datasetId);
    const tasks = listTasks(datasetId ? { datasetId } : undefined);
    const evaluations = listEvaluations(datasetId ? { datasetId } : undefined);
    const datasets = listDatasets();
    const activity = getActivityLogs(12);

    const verifiedTasks = tasks.filter((t) => t.validationStatus === 'Verified').length;
    const failedValidations = tasks.filter((t) => t.validationStatus === 'Failed').length;
    const needsReview = tasks.filter((t) => t.validationStatus === 'Needs review').length;

    const completedEvals = evaluations.filter((e) => e.status === 'completed' || e.status === 'demo_baseline');
    const correctEvals = completedEvals.filter((e) => e.isCorrect).length;
    const overallAccuracy =
      completedEvals.length > 0 ? Number(((correctEvals / completedEvals.length) * 100).toFixed(1)) : 0;
    const avgLatencyMs =
      evaluations.length > 0
        ? Math.round(evaluations.reduce((acc, e) => acc + e.latencyMs, 0) / evaluations.length)
        : 0;

    // Image generation activity grouped by date (last 10 distinct dates or today)
    const activityByDayMap = new Map<string, { date: string; images: number; tasks: number }>();
    for (const img of images) {
      const day = img.createdAt.slice(0, 10);
      const entry = activityByDayMap.get(day) || { date: day, images: 0, tasks: 0 };
      entry.images += 1;
      activityByDayMap.set(day, entry);
    }
    for (const task of tasks) {
      const day = task.createdAt.slice(0, 10);
      const entry = activityByDayMap.get(day) || { date: day, images: 0, tasks: 0 };
      entry.tasks += 1;
      activityByDayMap.set(day, entry);
    }
    const generationSeries = [...activityByDayMap.values()].sort((a, b) => a.date.localeCompare(b.date));

    // Category distribution from real tasks
    const categories: ChallengeCategory[] = [
      'Visual Counting',
      'Defect Localization',
      'Visual Comparison',
      'Visual Classification',
      'Multi-step Reasoning',
      'Challenging Conditions',
    ];
    const categoryDistribution = categories.map((cat) => ({
      category: cat,
      count: tasks.filter((t) => t.category === cat).length,
    }));

    // Model performance comparison from real evaluations
    const modelMap = new Map<string, { modelId: string; total: number; correct: number; latencySum: number; isDemo: boolean }>();
    for (const ev of evaluations) {
      const key = ev.modelId;
      const entry = modelMap.get(key) || {
        modelId: ev.modelId,
        total: 0,
        correct: 0,
        latencySum: 0,
        isDemo: ev.isDemo,
      };
      entry.total += 1;
      if (ev.isCorrect) entry.correct += 1;
      entry.latencySum += ev.latencyMs;
      modelMap.set(key, entry);
    }
    const modelComparison = [...modelMap.values()].map((m) => ({
      modelId: m.modelId,
      isDemo: m.isDemo,
      total: m.total,
      accuracy: m.total > 0 ? Number(((m.correct / m.total) * 100).toFixed(1)) : 0,
      avgLatencyMs: m.total > 0 ? Math.round(m.latencySum / m.total) : 0,
    }));

    // Difficulty-wise accuracy from real evaluations
    const difficulties: DifficultyLevel[] = ['Easy', 'Medium', 'Hard', 'Expert'];
    const difficultyAccuracy = difficulties.map((diff) => {
      const subset = completedEvals.filter((e) => e.difficulty === diff);
      const corr = subset.filter((e) => e.isCorrect).length;
      return {
        difficulty: diff,
        total: subset.length,
        correct: corr,
        accuracy: subset.length > 0 ? Number(((corr / subset.length) * 100).toFixed(1)) : 0,
      };
    });

    res.json({
      stats: {
        totalImages: images.length,
        totalTasks: tasks.length,
        verifiedAnswers: verifiedTasks,
        validationFailures: failedValidations,
        needsReviewCount: needsReview,
        totalEvaluations: evaluations.length,
        overallAccuracy,
        avgLatencyMs,
      },
      generationSeries,
      categoryDistribution,
      modelComparison,
      difficultyAccuracy,
      recentDatasets: datasets.slice(0, 5),
      recentEvaluations: evaluations.slice(0, 8),
      activity,
    });
  });

  // Datasets
  app.get('/api/datasets', (_req, res) => {
    res.json(listDatasets());
  });

  app.post('/api/datasets', (req, res) => {
    const body = req.body as { name?: string; description?: string; family?: SyntheticImageRecord['family'] };
    if (!body.name || !body.name.trim()) {
      res.status(400).json({ error: 'Dataset name is required.' });
      return;
    }
    const created = createDataset({
      name: body.name,
      description: body.description,
      family: body.family,
    });
    res.status(201).json(created);
  });

  app.patch('/api/datasets/:id', (req, res) => {
    const body = req.body as { name?: string; description?: string };
    if (!body.name || !body.name.trim()) {
      res.status(400).json({ error: 'Dataset name is required.' });
      return;
    }
    const updated = renameDataset(req.params.id, body.name, body.description);
    if (!updated) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }
    res.json(updated);
  });

  app.delete('/api/datasets/:id', (req, res) => {
    if (req.params.id === 'ds_default') {
      res.status(400).json({ error: 'Cannot delete the default workspace dataset.' });
      return;
    }
    const ok = deleteDataset(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/datasets/import', (req, res) => {
    try {
      const payload = req.body as {
        dataset?: { name?: string; description?: string; family?: SyntheticImageRecord['family'] };
        images?: SyntheticImageRecord[];
        tasks?: VisualTask[];
      };
      if (!payload || !payload.dataset?.name) {
        res.status(400).json({ error: 'Invalid import schema: dataset.name is required.' });
        return;
      }
      const createdDs = createDataset({
        name: payload.dataset.name,
        description: payload.dataset.description || 'Imported benchmark dataset',
        family: payload.dataset.family || 'solar_farm',
      });
      const images = Array.isArray(payload.images) ? payload.images : [];
      const tasks = Array.isArray(payload.tasks) ? payload.tasks : [];

      for (const img of images) {
        saveImageRecord({
          ...img,
          datasetId: createdDs.datasetId,
          createdAt: img.createdAt || new Date().toISOString(),
        });
      }
      if (tasks.length > 0) {
        saveTasksBatch(
          tasks.map((t) => ({
            ...t,
            datasetId: createdDs.datasetId,
            createdAt: t.createdAt || new Date().toISOString(),
          }))
        );
      }

      logActivity('dataset_imported', `Imported dataset "${createdDs.name}"`, {
        datasetId: createdDs.datasetId,
        images: images.length,
        tasks: tasks.length,
      });

      res.status(201).json({
        dataset: createdDs,
        importedImages: images.length,
        importedTasks: tasks.length,
      });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Import failed.' });
    }
  });

  // Images
  app.get('/api/images', (req, res) => {
    const datasetId = typeof req.query.datasetId === 'string' && req.query.datasetId ? req.query.datasetId : undefined;
    const includeBase64 = req.query.lite !== 'true';
    const items = listImages(datasetId);
    if (!includeBase64) {
      res.json(
        items.map((img) => ({
          ...img,
          imageBase64: '',
        }))
      );
      return;
    }
    res.json(items);
  });

  app.get('/api/images/:id', (req, res) => {
    const img = getImageById(req.params.id);
    if (!img) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }
    res.json(img);
  });

  app.get('/api/images/:id/download', (req, res) => {
    const img = getImageById(req.params.id);
    if (!img) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }
    const base64Data = img.imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    const buf = Buffer.from(base64Data, 'base64');
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Disposition', `attachment; filename="${img.imageId}_seed_${img.seed}.png"`);
    res.send(buf);
  });

  app.post('/api/images', (req, res) => {
    const record = req.body as SyntheticImageRecord;
    if (!record?.imageId || !record?.datasetId || !record?.imageBase64 || !record?.metadata || !record?.groundTruth) {
      res.status(400).json({ error: 'Missing required image record fields.' });
      return;
    }
    const saved = saveImageRecord(record);
    logActivity('image_generated', `Generated ${record.rows}x${record.cols} ${record.family} scene (seed ${record.seed})`, {
      imageId: record.imageId,
      datasetId: record.datasetId,
      totalPanels: record.totalPanels,
    });
    res.status(201).json(saved);
  });

  app.delete('/api/images/:id', (req, res) => {
    const ok = deleteImage(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Tasks
  app.get('/api/tasks', (req, res) => {
    const datasetId = typeof req.query.datasetId === 'string' && req.query.datasetId ? req.query.datasetId : undefined;
    const imageId = typeof req.query.imageId === 'string' && req.query.imageId ? req.query.imageId : undefined;
    res.json(listTasks({ datasetId, imageId }));
  });

  app.post('/api/tasks/batch', (req, res) => {
    const body = req.body as { tasks?: VisualTask[] };
    if (!Array.isArray(body.tasks) || body.tasks.length === 0) {
      res.status(400).json({ error: 'tasks array is required.' });
      return;
    }
    const saved = saveTasksBatch(body.tasks);
    logActivity('tasks_generated', `Generated ${saved.length} visual tasks for image ${saved[0].imageId}`, {
      imageId: saved[0].imageId,
      datasetId: saved[0].datasetId,
      count: saved.length,
    });
    res.status(201).json(saved);
  });

  app.post('/api/tasks/:id/verify', (req, res) => {
    const body = req.body as {
      referenceAnswer?: string;
      validationStatus?: VisualTask['validationStatus'];
      validationReport?: ValidationReport;
    };
    const existing = getTaskById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    if (!body.validationStatus || !body.validationReport || body.referenceAnswer === undefined) {
      res.status(400).json({ error: 'validationStatus, validationReport, and referenceAnswer are required.' });
      return;
    }
    const updated = updateTaskValidation(
      req.params.id,
      body.referenceAnswer,
      body.validationStatus,
      body.validationReport
    );
    logActivity('verification_run', `Verification ${body.validationStatus} on task ${req.params.id}`, {
      taskId: req.params.id,
      status: body.validationStatus,
    });
    res.json(updated);
  });

  app.delete('/api/tasks/:id', (req, res) => {
    const ok = deleteTask(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Evaluations
  app.get('/api/evaluations', (req, res) => {
    const datasetId = typeof req.query.datasetId === 'string' && req.query.datasetId ? req.query.datasetId : undefined;
    const modelId = typeof req.query.modelId === 'string' && req.query.modelId ? req.query.modelId : undefined;
    const includeDemo = req.query.includeDemo === 'false' ? false : true;
    res.json(listEvaluations({ datasetId, modelId, includeDemo }));
  });

  app.delete('/api/evaluations', (_req, res) => {
    const deleted = clearAllEvaluations();
    res.json({ deleted });
  });

  app.post('/api/evaluate', async (req, res) => {
    const body = req.body as { taskId?: string; modelId?: string };
    if (!body.taskId || !body.modelId) {
      res.status(400).json({ error: 'taskId and modelId are required.' });
      return;
    }
    const task = getTaskById(body.taskId);
    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    const image = getImageById(task.imageId);
    if (!image) {
      res.status(404).json({ error: 'Associated image not found.' });
      return;
    }

    const evaluationId = `eval_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();

    if (body.modelId === 'demo-baseline-v1') {
      const demoOut = generateDemoBaselineOutput(task);
      const scored = scoreModelResponse(task, demoOut.parsedAnswer, 'demo_baseline');
      const record: EvaluationRecord = {
        evaluationId,
        taskId: task.taskId,
        imageId: image.imageId,
        datasetId: task.datasetId,
        modelId: 'demo-baseline-v1',
        modelVersion: 'demo-baseline-v1 (Simulated)',
        isDemo: true,
        questionText: task.questionText,
        category: task.category,
        difficulty: task.difficulty,
        promptSent: `[DEMO BASELINE MODE] Question: ${task.questionText}`,
        rawResponse: JSON.stringify({
          answer: demoOut.parsedAnswer,
          explanation: demoOut.parsedExplanation,
          confidence: demoOut.selfReportedConfidence,
        }),
        parsedAnswer: demoOut.parsedAnswer,
        parsedExplanation: demoOut.parsedExplanation,
        selfReportedConfidence: demoOut.selfReportedConfidence,
        referenceAnswer: task.referenceAnswer,
        isCorrect: scored.isCorrect,
        correctnessScore: scored.correctnessScore,
        failureCategory: scored.failureCategory,
        latencyMs: demoOut.latencyMs,
        status: 'demo_baseline',
        createdAt: now,
      };
      saveEvaluation(record);
      logActivity(
        'evaluation_completed',
        `Demo Baseline evaluated task ${task.taskId}: ${record.isCorrect ? 'Correct' : 'Incorrect'}`,
        { evaluationId, taskId: task.taskId, isDemo: true, isCorrect: record.isCorrect }
      );
      res.json(record);
      return;
    }

    // Real Vision-Capable Gemini API call — strictly passes ONLY image + question + format rule (no ground truth!)
    const visionResult = await runGeminiVisionEvaluation({
      modelId: body.modelId,
      imageBase64: image.imageBase64,
      questionText: task.questionText,
      expectedFormat: task.expectedFormat,
    });

    const scored = scoreModelResponse(task, visionResult.parsedAnswer, visionResult.status);

    const record: EvaluationRecord = {
      evaluationId,
      taskId: task.taskId,
      imageId: image.imageId,
      datasetId: task.datasetId,
      modelId: body.modelId,
      modelVersion: visionResult.modelVersion,
      isDemo: false,
      questionText: task.questionText,
      category: task.category,
      difficulty: task.difficulty,
      promptSent: visionResult.promptSent,
      rawResponse: visionResult.rawResponse,
      parsedAnswer: visionResult.parsedAnswer,
      parsedExplanation: visionResult.parsedExplanation,
      selfReportedConfidence: visionResult.selfReportedConfidence,
      referenceAnswer: task.referenceAnswer,
      isCorrect: scored.isCorrect,
      correctnessScore: scored.correctnessScore,
      failureCategory: scored.failureCategory,
      latencyMs: visionResult.latencyMs,
      status: visionResult.status,
      errorMessage: visionResult.errorMessage,
      createdAt: now,
    };

    saveEvaluation(record);
    logActivity(
      'evaluation_completed',
      `${body.modelId} evaluated task ${task.taskId}: ${
        record.status === 'api_error' ? 'API Error' : record.isCorrect ? 'Correct' : 'Incorrect'
      }`,
      {
        evaluationId,
        taskId: task.taskId,
        modelId: body.modelId,
        isCorrect: record.isCorrect,
        latencyMs: record.latencyMs,
      }
    );

    res.json(record);
  });

  // Analytics computed strictly from real stored records
  app.get('/api/analytics', (req, res) => {
    const datasetId = typeof req.query.datasetId === 'string' && req.query.datasetId ? req.query.datasetId : undefined;
    const modelId = typeof req.query.modelId === 'string' && req.query.modelId ? req.query.modelId : undefined;
    const includeDemo = req.query.includeDemo === 'false' ? false : true;
    const dateFrom = typeof req.query.dateFrom === 'string' && req.query.dateFrom ? req.query.dateFrom : undefined;
    const dateTo = typeof req.query.dateTo === 'string' && req.query.dateTo ? req.query.dateTo : undefined;

    let evals = listEvaluations({ datasetId, modelId, includeDemo });
    if (dateFrom) {
      evals = evals.filter((e) => e.createdAt.slice(0, 10) >= dateFrom);
    }
    if (dateTo) {
      evals = evals.filter((e) => e.createdAt.slice(0, 10) <= dateTo);
    }

    const images = listImages(datasetId);
    const imageMap = new Map(images.map((img) => [img.imageId, img]));

    const validAttempts = evals.filter((e) => e.status === 'completed' || e.status === 'demo_baseline');
    const invalidCount = evals.filter((e) => e.status === 'invalid_response').length;
    const apiErrorCount = evals.filter((e) => e.status === 'api_error').length;

    // 1. Model-wise accuracy & latency
    const modelStatsMap = new Map<
      string,
      { modelId: string; isDemo: boolean; total: number; valid: number; correct: number; latencySum: number }
    >();
    for (const e of evals) {
      const m = modelStatsMap.get(e.modelId) || {
        modelId: e.modelId,
        isDemo: e.isDemo,
        total: 0,
        valid: 0,
        correct: 0,
        latencySum: 0,
      };
      m.total += 1;
      if (e.status === 'completed' || e.status === 'demo_baseline') {
        m.valid += 1;
        if (e.isCorrect) m.correct += 1;
      }
      m.latencySum += e.latencyMs;
      modelStatsMap.set(e.modelId, m);
    }

    const modelWise = [...modelStatsMap.values()].map((m) => ({
      modelId: m.modelId,
      isDemo: m.isDemo,
      total: m.total,
      accuracy: m.valid > 0 ? Number(((m.correct / m.valid) * 100).toFixed(1)) : 0,
      invalidRate: m.total > 0 ? Number((((m.total - m.valid) / m.total) * 100).toFixed(1)) : 0,
      avgLatencyMs: m.total > 0 ? Math.round(m.latencySum / m.total) : 0,
    }));

    // 2. Difficulty-wise performance
    const difficulties: DifficultyLevel[] = ['Easy', 'Medium', 'Hard', 'Expert'];
    const difficultyWise = difficulties.map((diff) => {
      const sub = validAttempts.filter((e) => e.difficulty === diff);
      const corr = sub.filter((e) => e.isCorrect).length;
      return {
        difficulty: diff,
        total: sub.length,
        correct: corr,
        accuracy: sub.length > 0 ? Number(((corr / sub.length) * 100).toFixed(1)) : 0,
      };
    });

    // 3. Category-wise performance
    const categories: ChallengeCategory[] = [
      'Visual Counting',
      'Defect Localization',
      'Visual Comparison',
      'Visual Classification',
      'Multi-step Reasoning',
      'Challenging Conditions',
    ];
    const categoryWise = categories.map((cat) => {
      const sub = validAttempts.filter((e) => e.category === cat);
      const corr = sub.filter((e) => e.isCorrect).length;
      return {
        category: cat,
        total: sub.length,
        correct: corr,
        accuracy: sub.length > 0 ? Number(((corr / sub.length) * 100).toFixed(1)) : 0,
      };
    });

    // 4. Failure category distribution
    const failureLabels: Record<string, string> = {
      incorrect_counting: 'Incorrect Counting',
      wrong_localization: 'Wrong Panel Localization',
      defect_category_confusion: 'Defect Category Confusion',
      shadow_defect_confusion: 'Shadow / Defect Confusion',
      multistep_calculation_error: 'Multi-step Calculation Error',
      invalid_or_unsupported_format: 'Invalid or Unsupported Answer',
    };
    const failureMap = new Map<string, number>();
    for (const e of evals) {
      if (!e.isCorrect && e.failureCategory !== 'none') {
        failureMap.set(e.failureCategory, (failureMap.get(e.failureCategory) || 0) + 1);
      }
    }
    const failureDistribution = Object.entries(failureLabels).map(([key, label]) => ({
      key,
      label,
      count: failureMap.get(key) || 0,
    }));

    // 5. Visual conditions performance
    const conditionBuckets = new Map<string, { condition: string; total: number; correct: number }>();
    for (const e of validAttempts) {
      const img = imageMap.get(e.imageId);
      const conds = img?.metadata?.config?.conditions || ['clean'];
      for (const c of conds) {
        const entry = conditionBuckets.get(c) || { condition: c, total: 0, correct: 0 };
        entry.total += 1;
        if (e.isCorrect) entry.correct += 1;
        conditionBuckets.set(c, entry);
      }
    }
    const conditionWise = [...conditionBuckets.values()].map((c) => ({
      condition: c.condition,
      total: c.total,
      accuracy: c.total > 0 ? Number(((c.correct / c.total) * 100).toFixed(1)) : 0,
    }));

    // 6. Real confusion matrix for Defect/Condition classification & counting accuracy
    const confusionRows: Array<{ expected: string; predicted: string; count: number }> = [];
    const pairCounts = new Map<string, number>();
    for (const e of validAttempts) {
      const refShort = e.referenceAnswer.length > 18 ? `${e.referenceAnswer.slice(0, 18)}…` : e.referenceAnswer;
      const predShort = e.parsedAnswer.length > 18 ? `${e.parsedAnswer.slice(0, 18)}…` : e.parsedAnswer;
      const k = `${refShort}|||${predShort}`;
      pairCounts.set(k, (pairCounts.get(k) || 0) + 1);
    }
    for (const [k, count] of pairCounts.entries()) {
      const [expected, predicted] = k.split('|||');
      confusionRows.push({ expected, predicted, count });
    }
    confusionRows.sort((a, b) => b.count - a.count);

    // 7. Numerical & Localization specific metrics
    const countTasks = validAttempts.filter((e) => e.category === 'Visual Counting');
    const numericalAccuracy =
      countTasks.length > 0
        ? Number(((countTasks.filter((e) => e.isCorrect).length / countTasks.length) * 100).toFixed(1))
        : 0;
    const locTasks = validAttempts.filter((e) => e.category === 'Defect Localization');
    const localizationAccuracy =
      locTasks.length > 0
        ? Number(((locTasks.filter((e) => e.isCorrect).length / locTasks.length) * 100).toFixed(1))
        : 0;
    const exactMatchAccuracy =
      validAttempts.length > 0
        ? Number(((validAttempts.filter((e) => e.isCorrect).length / validAttempts.length) * 100).toFixed(1))
        : 0;

    // 8. Confidence Calibration (Self-Reported Confidence vs Empirical Accuracy + ECE)
    const confBucketsDef = [
      { label: '0–50%', min: 0, max: 0.5 },
      { label: '50–75%', min: 0.5, max: 0.75 },
      { label: '75–90%', min: 0.75, max: 0.9 },
      { label: '90–100%', min: 0.9, max: 1.01 },
    ];
    const withConf = validAttempts.filter((e) => e.selfReportedConfidence !== null);
    let eceSum = 0;
    const calibrationBuckets = confBucketsDef.map((b) => {
      const sub = withConf.filter(
        (e) => (e.selfReportedConfidence as number) >= b.min && (e.selfReportedConfidence as number) < b.max
      );
      const count = sub.length;
      const avgConfPct =
        count > 0
          ? Number(((sub.reduce((acc, e) => acc + (e.selfReportedConfidence as number), 0) / count) * 100).toFixed(1))
          : 0;
      const empiricalAccPct =
        count > 0 ? Number(((sub.filter((e) => e.isCorrect).length / count) * 100).toFixed(1)) : 0;
      if (count > 0 && withConf.length > 0) {
        eceSum += (count / withConf.length) * Math.abs(empiricalAccPct - avgConfPct);
      }
      return {
        bucket: b.label,
        count,
        avgConfidencePct: avgConfPct,
        empiricalAccuracyPct: empiricalAccPct,
      };
    });
    const expectedCalibrationError = withConf.length > 0 ? Number(eceSum.toFixed(1)) : 0;

    res.json({
      summary: {
        totalEvaluations: evals.length,
        exactMatchAccuracy,
        numericalAccuracy,
        localizationAccuracy,
        invalidResponseRate:
          evals.length > 0 ? Number((((invalidCount + apiErrorCount) / evals.length) * 100).toFixed(1)) : 0,
        avgLatencyMs:
          evals.length > 0 ? Math.round(evals.reduce((s, e) => s + e.latencyMs, 0) / evals.length) : 0,
        expectedCalibrationError,
      },
      modelWise,
      difficultyWise,
      categoryWise,
      failureDistribution,
      conditionWise,
      calibrationBuckets,
      confusionPairs: confusionRows.slice(0, 15),
      history: evals.slice(0, 50),
    });
  });

  app.post('/api/activity/log-export', (req, res) => {
    const body = req.body as { datasetId?: string; format?: string };
    logActivity('dataset_exported', `Exported dataset ${body.datasetId || ''} as ${body.format || 'JSON'}`, {
      datasetId: body.datasetId || '',
      format: body.format || 'JSON',
    });
    res.json({ ok: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('/{*path}', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SuryaSight AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SuryaSight AI server:', err);
  process.exit(1);
});
