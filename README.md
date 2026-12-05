# SuryaSight AI
### Synthetic Visual Intelligence & Benchmarking Platform

**Generate. Question. Verify. Evaluate.**

SuryaSight AI is an automated Visual Task Factory that generates synthetic images, creates visual reasoning challenges, establishes independently verified ground-truth answers, and evaluates the visual understanding capabilities of multimodal AI models.

**Hackathon:** Frontier AI Hackathon 2026  
**Challenge:** Track 2 – Visual Task Factory  
**Domain:** Synthetic Visual Intelligence  
**Application:** Solar Farm Inspection

---

## Overview

How reliably can multimodal AI models understand and interpret visual information?

SuryaSight AI addresses this challenge through an automated benchmarking pipeline. Using synthetic solar-farm images, the platform generates visual tasks, validates reference answers independently, and evaluates AI model performance.

## Problem Statement

Evaluating the actual visual reasoning capabilities of multimodal AI models remains challenging.

- Inaccurate visual counting.
- Incorrect object localization.
- Confusion between similar visual patterns.
- Weaknesses in multi-step visual reasoning.
- Limited scalability of manually created benchmarks.

## Proposed Solution

An automated pipeline consisting of five components:

| Component | Function |
|---|---|
| Image Factory | Generates synthetic visual datasets |
| Task Generator | Creates image-based questions |
| Verification Engine | Establishes independent reference answers |
| AI Evaluator | Tests multimodal AI models |
| Analytics Engine | Measures accuracy and identifies failures |

## Visual Challenge Categories

1. **Visual Counting** – Counting objects and defects.
2. **Defect Localization** – Identifying exact visual coordinates.
3. **Visual Comparison** – Comparing multiple image regions.
4. **Visual Classification** – Distinguishing different defect types.
5. **Multi-step Reasoning** – Solving questions requiring multiple visual observations.
6. **Complex Visual Conditions** – Evaluating shadows, occlusion and visual complexity.

## Ground-Truth Verification

Every generated image maintains structured metadata containing object IDs, coordinates, defect labels and scene configurations.

Reference answers are calculated using deterministic algorithms rather than the AI model being evaluated.

This ensures:
- Independent answer verification.
- Reproducible image generation.
- Traceable benchmark datasets.
- Reliable model evaluation.

## Evaluation Metrics

- Exact Match Accuracy
- Numerical Accuracy
- Localization Accuracy
- Category-wise Accuracy
- Difficulty-wise Accuracy
- Invalid Response Rate
- Average Response Time
- Error Analysis

## Technology Stack

| Technology | Purpose |
|---|---|
| Python | Core processing |
| React + TypeScript | Frontend |
| FastAPI | Backend |
| Google Gemini API | Multimodal AI evaluation |
| OpenCV + Pillow | Image processing |
| SVG / HTML Canvas | Synthetic image rendering |
| SQLite + JSON | Data storage |
| NumPy | Numerical computation |
| Recharts | Data visualization |
| pytest | Testing and validation |

## Evaluation Integrity

- Ground-truth answers are established independently.
- Questions must be supported by visual evidence.
- Hidden reference metadata is not provided to evaluated models.
- Model predictions are compared against verified answers.
- Demonstration results are distinguished from actual evaluations.

## Future Scope

Extend the Visual Task Factory to additional image families:

- Agriculture and crop monitoring.
- Infrastructure inspection.
- Industrial manufacturing.
- Road and traffic analysis.
- Building inspection.

Each domain will require its own image generator, metadata schema and verification logic.

## Hackathon Deliverables

- Functional software prototype.
- Synthetic visual datasets.
- Automated question generation.
- Independently verified reference answers.
- Multimodal AI evaluation.
- Benchmark analytics and validation reports.

## Project Team

**Team:** SuryaSight AI  
**Team Leader:** Uday Sri Yaramati  
**GitHub:** [Udaysri2025](https://github.com/Udaysri2025)

---

**SuryaSight AI**  
*Making visual intelligence measurable, reproducible and verifiable.*
