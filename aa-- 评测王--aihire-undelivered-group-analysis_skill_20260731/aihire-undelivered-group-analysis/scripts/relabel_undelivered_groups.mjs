import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";

const requireFromCwd = createRequire(path.join(process.cwd(), "skill-runner.mjs"));
const { FileBlob, SpreadsheetFile } = requireFromCwd("@oai/artifact-tool");

const DIRECT = new Set([
  "画像/职类信号不一致，AI未澄清",
  "同城/同圈同职类库存存在但AI未推进",
  "异地同职类库存可确认但AI未推荐",
]);

const BREAKPOINT = new Set(["已推荐但未交付，需人工复核"]);

const INVENTORY_FIRST = new Set([
  "推荐与住家/班次/全兼职偏好不匹配",
  "推荐与城市距离偏好不匹配",
  "仅有异地同职类库存，距离偏好待确认",
  "推荐职类与用户意向不匹配",
  "同城/同圈仅有其他职类库存",
]);

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i];
    if (!key.startsWith("--")) continue;
    const name = key.slice(2);
    const value = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "true";
    args[name] = value;
  }
  return args;
}

function normalize(value) {
  return String(value ?? "").trim();
}

function groupFor(reason) {
  if (DIRECT.has(reason)) return "有更合适职位/方向但AI未继续确认";
  if (BREAKPOINT.has(reason)) return "已推荐但未交付，需断点复盘";
  if (INVENTORY_FIRST.has(reason)) return "需要库存前置补问后再推荐";
  return "当前不适合直接推荐";
}

function city(row) {
  return normalize(row["用户意向城市"] || row["用户所在地城市"] || "本地");
}

function category(row) {
  return normalize(row["用户意向职类_归一"] || row["用户意向职类原文"] || "该方向");
}

function candidateFromReason(row) {
  const note = normalize(row["准确原因备注"]);
  const match = note.match(/岗位：([^；]+)/);
  return match ? match[1] : "";
}

function adviceFor(row) {
  const reason = normalize(row["准确原因类型"]);
  const c = city(row);
  const cat = category(row);
  const embeddedCandidate = candidateFromReason(row);

  switch (reason) {
    case "画像/职类信号不一致，AI未澄清":
      return `先澄清用户真实方向，再推荐。话术：我看到您既提到${cat}，聊天里也有其他证书/经验信号，您是优先看${cat}，还是相关照护/家政方向也考虑？${embeddedCandidate ? `这边可先拿 ${embeddedCandidate} 给您确认。` : "确认后我按您选的方向查岗位。"}`;
    case "同城/同圈同职类库存存在但AI未推进":
      return `不要只登记，直接拿同城/同城市圈同职类岗位确认。话术：${c}附近现在有${cat}方向岗位，我先把地点、薪资、班次说清楚，您看能不能接受；合适我再帮您对接老师。`;
    case "异地同职类库存可确认但AI未推荐":
      return `用户已有跨城/不限地区信号，应拿异地同职类岗位确认。话术：本地暂时没有完全匹配的${cat}，但外地有同类岗位；如果薪资和住宿合适，您愿意先听老师介绍吗？`;
    case "已推荐但未交付，需人工复核":
      return "复盘断点：查用户是否已同意、拉群/约面工具是否成功、老师是否承接。话术：上次给您看的这个岗位，您主要卡在地点、薪资还是时间？我帮您把问题带给老师确认，合适再继续。";
    case "推荐与住家/班次/全兼职偏好不匹配":
      return "系统先判断本地/临近是否有符合住家、班次、全兼职的库存；有则换岗，无则说明边界。话术：这个岗位和您想要的班次/住家方式不完全一致，我不硬推；临近地区有住家/更匹配班次的职位，您考虑吗？";
    case "推荐与城市距离偏好不匹配":
      return "先查本地/同城市圈库存；本地无合适时，不问“只看本地吗”，改为给明确替代。话术：您这边本地暂时没有完全合适岗位，临近地区有一个住家职位，薪资/内容是这样的，您考虑吗？";
    case "仅有异地同职类库存，距离偏好待确认":
      return `先确认跨城、住家和薪资底线，再推荐异地同职类。话术：${c}暂时没有${cat}，外地有同类岗位；如果包住或薪资达到您的预期，您愿意了解吗？`;
    case "推荐职类与用户意向不匹配":
      return "先承认岗位差异，不把近似岗位包装成完全匹配。话术：这个和您看的方向不完全一样，我不硬推；它相似的是这些内容，不同的是这些内容，您愿意先听老师确认吗？";
    case "同城/同圈仅有其他职类库存":
      return `先说明${c}暂无${cat}同类库存，再给同城相邻职类选项。话术：本地暂时没有${cat}，但有其他家政相邻岗位；我先把差异讲清楚，您听完不合适我再登记原方向。`;
    case "硬性条件不满足":
      return "停止推进原岗位，先判断是否有同城/同圈相邻职类可过年龄/性别等已知硬条件；没有则低打扰登记。话术：这个岗位的年龄/性别要求暂时不合适，我不硬推；如果您愿意，我帮您看更匹配的相邻岗位。";
    case "薪资/费用/培训顾虑未消除":
      return "先正面回答费用、培训、底薪、结算等顾虑；已知事实直接说，未知费用不承诺，交给老师前置确认。话术：推荐工作/上户对接不收费；培训费、证书费、底薪和结算我先让老师讲清楚，您确认能接受再继续。";
    case "用户暂不考虑或时间未就绪":
      return "不要重复硬推同岗位，低打扰收口并约定回访节点。话术：好的，您先忙；等您离职/有时间后我再按本地和临近住家岗位帮您看，有变化也可以随时找我。";
    case "意向信息不完整或无法映射库存职类":
      return "先补关键槽位：城市、具体职类、是否接受家政相邻方向、是否住家/跨城；补完再查库存。话术：我先确认一下，您优先看哪个城市、想做哪类活，临近地区住家岗位能不能考虑？";
    case "当地/同城市圈暂无该职类库存":
      return `不要承诺本地有岗；先说明${c}及同城市圈暂无${cat}，再判断临近住家/异地同类是否可问。话术：本地暂时没有完全匹配岗位，临近地区有住家职位您考虑吗？不考虑我先登记原方向。`;
    case "非家政/非当前库存方向":
      return "当前库存不覆盖用户方向时，不硬转家政；先解释边界，再询问是否愿意听家政相邻方向。话术：您看的方向目前不在我们当前库存里；如果也考虑保洁、护工、保姆等家政岗位，我可以再帮您看。";
    default:
      return "按库存前置原则处理：先判断本地/同圈/临近住家/同职类库存，再决定推荐、补问或登记；话术中必须说明岗位差异和不可确认字段。";
  }
}

const args = parseArgs(process.argv);
if (!args.input) {
  throw new Error("Usage: node relabel_undelivered_groups.mjs --input <xlsx> [--output <xlsx>] [--sheet 明细_两类未交付] [--preview <png>]");
}

const inputPath = path.resolve(args.input);
const outputPath = path.resolve(
  args.output ||
    inputPath.replace(/\.xlsx$/i, "_四组分组与改进建议前置.xlsx"),
);
const sheetName = args.sheet || "明细_两类未交付";

await fs.mkdir(path.dirname(outputPath), { recursive: true });
const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(inputPath));
const sheet = workbook.worksheets.getItem(sheetName);
const used = sheet.getUsedRange(true);
const values = used.values;
const headers = values[0].map(normalize);
const reasonIndex = headers.indexOf("准确原因类型");
if (reasonIndex === -1) {
  throw new Error(`Sheet ${sheetName} must contain column 准确原因类型 before relabeling.`);
}

const rows = values.slice(1).map((row) =>
  Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""])),
);

const updates = [["未交付类型分组", "改进建议（应该怎么处理，话术建议）"]];
const counts = {};
for (const row of rows) {
  const group = groupFor(normalize(row["准确原因类型"]));
  counts[group] = (counts[group] || 0) + 1;
  updates.push([group, adviceFor(row)]);
}

const lastRow = updates.length;
sheet.getRange(`B1:C${lastRow}`).values = updates;
sheet.getRange(`B1:C${lastRow}`).format.wrapText = true;
sheet.getRange("B1:C1").format = {
  fill: "#1F4E78",
  font: { bold: true, color: "#FFFFFF" },
  wrapText: true,
};
sheet.getRange(`B2:B${lastRow}`).format.columnWidthPx = 190;
sheet.getRange(`C2:C${lastRow}`).format.columnWidthPx = 520;
sheet.getRange(`A1:C${lastRow}`).format.borders = {
  preset: "all",
  style: "thin",
  color: "#D9E2F3",
};

const errors = await workbook.inspect({
  kind: "match",
  searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A",
  options: { useRegex: true, maxResults: 100 },
  summary: "final formula error scan",
  maxChars: 3000,
});

if (args.preview) {
  const previewPath = path.resolve(args.preview);
  await fs.mkdir(path.dirname(previewPath), { recursive: true });
  const preview = await workbook.render({
    sheetName,
    range: "A1:F30",
    scale: 1,
    format: "png",
  });
  await fs.writeFile(previewPath, new Uint8Array(await preview.arrayBuffer()));
}

const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(outputPath);

console.log(JSON.stringify({ output: outputPath, rows: rows.length, counts, errorScan: errors.ndjson }, null, 2));
