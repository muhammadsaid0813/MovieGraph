import fs from 'node:fs';
import path from 'node:path';
import { ItemBasedCFEngine } from './collaborativeFiltering.ts';
import { loadDefaultMovieLensDataset, parseCsvDatasetFromStrings } from './csvPipeline.ts';
import { evaluateModels } from './evaluator.ts';
import type { DatasetStats, EvaluationReport, ParsedDataset } from './types.ts';

export class MLService {
  private readonly rootDir: string;
  private dataset: ParsedDataset;
  private engine: ItemBasedCFEngine;
  private evaluation: EvaluationReport;

  constructor(rootDir: string) {
    this.rootDir = rootDir;
    const start = performance.now();
    this.dataset = loadDefaultMovieLensDataset(rootDir);
    this.engine = ItemBasedCFEngine.fromDataset(this.dataset);
    this.evaluation = this.loadOrComputeEvaluation(this.dataset);
    const elapsed = Math.round(performance.now() - start);
    console.log(
      `[MovieGraph ML] Loaded "${this.dataset.datasetName}" (${this.dataset.stats.totalMovies} movies, ${this.dataset.stats.totalRatings} ratings) in ${elapsed}ms`
    );
  }

  private loadOrComputeEvaluation(dataset: ParsedDataset): EvaluationReport {
    const cachePath = path.join(this.rootDir, 'data', 'app', 'eval_cache.json');
    const signature = `${dataset.datasetName}:${dataset.stats.totalMovies}:${dataset.stats.totalRatings}:${dataset.stats.totalUsers}`;
    try {
      if (fs.existsSync(cachePath)) {
        const raw = JSON.parse(fs.readFileSync(cachePath, 'utf-8')) as {
          signature: string;
          report: EvaluationReport;
        };
        if (raw.signature === signature && raw.report?.models?.length === 3) {
          return raw.report;
        }
      }
    } catch {
      // ignore corrupted cache and recompute
    }

    const report = evaluateModels(dataset);
    try {
      const dir = path.dirname(cachePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(cachePath, JSON.stringify({ signature, report }, null, 2));
    } catch {
      // ignore cache write issues
    }
    return report;
  }

  public getStats(): DatasetStats {
    return this.dataset.stats;
  }

  public getEngine(): ItemBasedCFEngine {
    return this.engine;
  }

  public getEvaluation(): EvaluationReport {
    return this.evaluation;
  }

  public reloadFromCsvStrings(params: {
    moviesCsv: string;
    ratingsCsv: string;
    tagsCsv?: string;
    datasetName?: string;
  }): { stats: DatasetStats; evaluation: EvaluationReport } {
    const parsed = parseCsvDatasetFromStrings({
      moviesCsv: params.moviesCsv,
      ratingsCsv: params.ratingsCsv,
      tagsCsv: params.tagsCsv,
      datasetName: params.datasetName || 'Uploaded Custom Dataset',
      isDemo: false,
    });
    const nextEngine = ItemBasedCFEngine.fromDataset(parsed);
    const nextEval = evaluateModels(parsed);

    this.dataset = parsed;
    this.engine = nextEngine;
    this.evaluation = nextEval;

    return {
      stats: this.dataset.stats,
      evaluation: this.evaluation,
    };
  }
}
