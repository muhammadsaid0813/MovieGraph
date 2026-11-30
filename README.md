# MovieGraph

**Discover the hidden connections between movies.**

MovieGraph is a full-stack Machine Learning and 3D spatial visualization platform built around genuine Item-Based Collaborative Filtering, Cosine Similarity, Matrix Factorization (Truncated SVD), and an interactive Three.js 3D Movie Universe powered directly by structured MovieLens CSV datasets.

---

## Architecture & Project Structure

- `server.ts` — Express + Vite full-stack server running on port 3000.
- `server/ml/` — Self-contained Machine Learning engine separated from HTTP and UI layers:
  - `csvPipeline.ts` — RFC-4180 CSV parser, column validator, `(userId, movieId)` deduplication, rating range validation (`[0.5, 5.0]`), and dataset statistics builder.
  - `collaborativeFiltering.ts` — Sparse CSR/CSC user-item matrix, Cosine Similarity with shrinkage weighting, Top-K neighbor index, weighted mean-deviation rating prediction, and Bayesian popularity fallback.
  - `svdModel.ts` — Regularized Biased Matrix Factorization (20-factor Truncated SVD via SGD) for Model Lab benchmarking.
  - `evaluator.ts` — Leakage-free stratified 80/20 per-user train/test evaluation computing RMSE, MAE, Precision@10, Recall@10, and Catalog Coverage.
  - `graphBuilder.ts` — Similarity-driven 3D force-directed spatial graph builder around a selected movie or user taste profile.
- `server/db/sqlite.ts` — SQLite persistence (`data/app/moviegraph.db`) storing guest profiles, user ratings, preferences, and recently explored history separately from raw CSVs.
- `server/api/routes.ts` — REST API endpoints under `/api/*`.
- `src/` — React + TypeScript + Tailwind CSS + Three.js + Recharts frontend with 5 routes (`/`, `/onboarding`, `/recommendations`, `/universe`, `/model-lab`).

---

## Dataset Setup (MovieLens)

MovieGraph ships configured to load the official **MovieLens `ml-latest-small`** CSV files (`movies.csv`, `ratings.csv`, optional `tags.csv`) from:

```
data/raw/ml-latest-small/
```

If CSV files are replaced or uploaded via the **Model Lab → Upload Custom CSV Dataset** interface, the pipeline automatically:
1. Validates required columns (`movieId, title, genres` and `userId, movieId, rating`).
2. Filters invalid rating values outside `[0.5, 5.0]` and unknown `movieId` rows.
3. Deduplicates duplicate `(userId, movieId)` ratings by keeping the latest timestamp.
4. Rebuilds the sparse matrix, precomputed neighbor cache, and held-out evaluation report.

*(If no CSV files exist on disk, a clearly labeled DEMO fallback dataset activates so the UI never fails silently.)*

---

## Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

To run typechecking and production build:

```bash
npm run lint
npm run build
npm start
```

---

## Implemented Machine Learning Algorithms & Metrics

### 1. Item-Based Collaborative Filtering (Primary Engine)
- **Sparse User-Item Matrix**: Ratings are indexed into Compressed Sparse Row (CSR) and Compressed Sparse Column (CSC) typed arrays (`Int32Array` / `Float64Array`), avoiding dense allocation across ~98.3% sparse matrices.
- **Cosine Similarity & Shrinkage**: Pairwise item similarity is computed over co-rated users as `cos(i, j) = (r_i · r_j) / (||r_i|| * ||r_j||)` with shrinkage `n_ij / (n_ij + 5)` to stabilize pairs with very few co-raters. Top `K = 40` neighbors are cached per movie.
- **Weighted Deviation Prediction**: For a user `u` with mean rating `mu_u`, predicted rating for unseen item `i` is:
  `r_hat(u, i) = mu_u + sum(sim(i, j) * (r_{u,j} - mu_u)) / sum(|sim(i, j)|)`
  clipped to `[0.5, 5.0]`. Already-rated movies are excluded. Profiles with `< 5` ratings use a **Bayesian Popularity Fallback**.

### 2. Truncated SVD (Matrix Factorization Comparison)
- Models `r_hat(u, i) = mu + b_u + b_i + p_u · q_i` with `k = 20` latent factors and L2 regularization (`reg = 0.045`) trained over held-out training splits.

### 3. Evaluation Metrics (80/20 Leakage-Free Split)
- **RMSE (Root Mean Squared Error)**: Penalizes large rating prediction errors on held-out test ratings.
- **MAE (Mean Absolute Error)**: Average absolute difference in stars between predicted and actual held-out ratings.
- **Precision@10**: Fraction of the Top-10 recommended movies that the user actually rated `>= 3.5` in the held-out test set.
- **Recall@10**: Fraction of all held-out relevant movies (`>= 3.5` stars) captured inside the Top-10 recommendations.
- **Coverage**: Percentage of distinct catalog items appearing across generated recommendation lists.

---

## Completed Features & Known Limitations

### Completed
- End-to-end MovieLens `ml-latest-small` CSV ingestion (9,742 movies, 100,836 ratings, 610 users, 3,683 tags).
- Persistent SQLite guest profiles, 0.5–5.0 star ratings, and explored movie tracking.
- Discovery Dashboard, Taste Profile Onboarding (search, genre filter, 5-rating gate), Personalized Recommendations with model explanations, and Movie Detail Drawer.
- Interactive Three.js 3D Movie Universe (similarity-based spatial layout, `InstancedMesh`, composite focal beacon, hover tooltip, node inspector, search-to-center, filters, legend, and 2D constellation fallback).
- Model Lab with real train/test evaluation benchmarks, rating distribution chart, custom CSV uploader, Cosine Similarity Explorer, and Prediction Math Explorer.

### Known Limitations
- Because Node.js runs the ML engine in-process without Python/FastAPI dependencies in this runtime, custom CSV uploads are optimized for small-to-medium MovieLens datasets (up to ~250k ratings) within the 20MB JSON upload cap.
- 3D Universe renders focused similarity neighborhoods (~90–95 connected nodes around a focal movie or taste profile) rather than all 9,742 nodes simultaneously to preserve visual clarity and 60fps performance.
