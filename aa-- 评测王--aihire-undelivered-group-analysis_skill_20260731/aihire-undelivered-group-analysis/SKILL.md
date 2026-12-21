---
name: aihire-undelivered-group-analysis
description: 使用未交付组分析aihire-undelivered-group-analysis将aihire未交付线索重新分类为四组，并生成Excel/PDF输出。Analyze AIHire C-side WeCom private-chat undelivered leads and create the “未交付线索分组拆解分析” outputs. Use when the user asks to classify “无匹配岗位或当地暂无岗位” and “城市距离/住家班次等偏好不匹配” leads, split undelivered cases into four operational groups, add Excel columns for 未交付类型分组 and 改进建议/话术建议, analyze whether objections can be resolved, or generate/update the matching-analysis Excel/PDF report for AIHire.
---

# AIHire 未交付线索分组拆解分析

## Purpose

Turn AIHire未交付线索明细 into an operational复盘:

- Classify each lead into four groups.
- Preserve accurate reason evidence while front-loading action labels.
- Generate concise improvement advice and user-facing话术方向.
- Produce or update an Excel明细 and a PDF report titled `未交付线索分组拆解分析`.

## Required Companion Skills

- Use `wenshu-data-analyst` when fresh DMS/Wenshu data must be queried.
- Use `spreadsheets` when reading, editing, rendering, or exporting `.xlsx`.
- Use `pdf` when generating or changing PDF reports; render PNG previews before delivery.

If the user provides or references an existing workbook/report in the workspace, use that first before querying.

## Inputs

Prefer a workbook with sheet `明细_两类未交付` and these columns:

- `序号`
- `未交付原因`
- `准确原因类型`
- `准确原因备注`
- `用户所在地城市`
- `用户意向城市`
- `用户意向职类_归一`
- `AI推荐城市`
- `AI推荐职类`
- `更近似候选岗位Top3`
- `城市圈内候选岗位Top3`
- `用户文本摘要_截取`
- `AI文本摘要_截取`

If `准确原因类型` or `准确原因备注` is missing, first perform the underlying matching analysis from conversation/profile/inventory data before relabeling B/C.

## Core Workflow

1. **Normalize scope.** State the analysis period with Asia/Shanghai timestamps and keep the source coverage gap visible.
2. **Build or locate the reason-fronted workbook.** The source workbook should already contain row-level `准确原因类型` and `准确原因备注`.
3. **Read detailed rules.** Load `references/analysis-rules.md` before classifying, writing advice, or generating the PDF.
4. **Relabel Excel details.** In sheet `明细_两类未交付`, set:
   - B列: `未交付类型分组`
   - C列: `改进建议（应该怎么处理，话术建议）`
   - D列: keep `准确原因备注`
5. **Validate group counts.** The four groups should sum to the row count. For the 2026-07-06 to 2026-07-30 16:00 baseline, expected counts were `101 / 58 / 771 / 745`; do not hardcode these for other periods.
6. **Generate the PDF report when requested.** Use title `未交付线索分组拆解分析`. Include four KPI cards, group table, direct-opportunity analysis, inventory-first questioning, hard-condition alternative analysis, and action recommendations.
7. **Verify outputs.** Render at least the key Excel range and the first page of the PDF. Scan formula errors in Excel. Confirm PDF metadata/title if the title changes.

## Four Groups

Use the mapping in `references/analysis-rules.md`:

- `有更合适职位/方向但AI未继续确认`
- `已推荐但未交付，需断点复盘`
- `需要库存前置补问后再推荐`
- `当前不适合直接推荐`

Treat `当前不适合直接推荐` as a diagnostic bucket, not a final “no opportunity” verdict. For objection cases, further split into:

- 明确可化解/可继续推进
- 需补证或换岗后再化解
- 不建议继续强推

## Reusable Script

Use `scripts/relabel_undelivered_groups.mjs` for deterministic Excel B/C relabeling when the workbook already has `准确原因类型`.

Example:

```bash
node /Users/a58/.codex/skills/aihire-undelivered-group-analysis/scripts/relabel_undelivered_groups.mjs \
  --input outputs/两类未交付_城市职类匹配与城市圈分析_原因前置_20260706_20260730_1600.xlsx \
  --output outputs/两类未交付_四组分组与改进建议前置_20260706_20260730_1600.xlsx \
  --preview outputs/workbook_previews/明细_四组分组与改进建议.png
```

Run it from a workspace where `@oai/artifact-tool` is resolvable. If needed, call `load_workspace_dependencies` and create a local `node_modules` symlink to the bundled Node packages, following the `spreadsheets` skill.

## Output Naming

Use descriptive Chinese names with the period suffix:

- Excel: `两类未交付_四组分组与改进建议前置_<period>.xlsx`
- PDF: `未交付线索分组拆解分析_<period>.pdf`
- Preview: `明细_四组分组与改进建议.png`

Do not overwrite source workbooks unless the user explicitly asks.
