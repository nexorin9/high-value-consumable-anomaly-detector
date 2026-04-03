/**
 * 高值耗材使用异常检测台账 - 主程序入口
 * 编排完整流程：CLI参数解析 → 加载数据 → 计算基线 → 运行检测器 → 聚合异常 → 输出报告
 */

import chalk from 'chalk';
import { getConfig } from './config'; // 加载 .env 配置
import { parseAndValidate } from './cli';
import { loadSurgeryRecords } from './loaders/surgeryLoader';
import { loadSupplyRecords } from './loaders/supplyLoader';
import { loadMapping } from './loaders/mappingLoader';
import { computeAllBaselines } from './engines/baselineEngine';
import { detectLongitudinalAnomalies } from './engines/detectors/longitudinalDetector';
import { detectHorizontalAnomalies } from './engines/detectors/horizontalDetector';
import { detectSpecAnomalies } from './engines/detectors/specMatchDetector';
import { aggregateAnomalies, getSummary } from './engines/anomalyAggregator';
import { generatePDF } from './reporters/pdfReporter';
import { generateExcel } from './reporters/excelReporter';
import { exportAllJSON } from './reporters/jsonExporter';
import { generateStandaloneHTML } from './reporters/htmlReporter';
import { CLIOptions } from './types';
import * as path from 'path';

/**
 * 带颜色的进度信息输出
 */
function logProgress(message: string, stage?: string): void {
  const time = chalk.gray(`[${new Date().toLocaleTimeString('zh-CN')}]`);
  const stageStr = stage ? chalk.blue(`[${stage}]`) : '';
  console.log(`${time} ${stageStr} ${message}`);
}

/**
 * 成功信息（绿色）
 */
function logSuccess(message: string): void {
  console.log(chalk.green(`  ✓ ${message}`));
}

/**
 * 警告信息（黄色）
 */
function logWarning(message: string): void {
  console.log(chalk.yellow(`  ⚠ ${message}`));
}

/**
 * 错误信息（红色）
 */
function logError(message: string): void {
  console.log(chalk.red(`  ✗ ${message}`));
}

/**
 * 阶段标题（粗体蓝色）
 */
function logStageTitle(message: string): void {
  console.log(chalk.blue.bold(`\n▶ ${message}`));
}

/**
 * 打印分隔线
 */
function logSeparator(): void {
  console.log(chalk.gray('─'.repeat(60)));
}

/**
 * 打印阶段分隔线（更醒目）
 */
function logStageSeparator(): void {
  console.log(chalk.blue.bold('═'.repeat(60)));
}

/**
 * 记录阶段开始时间
 */
const stageTimers: Map<string, number> = new Map();

/**
 * 开始计时
 */
function startStage(stage: string): void {
  stageTimers.set(stage, Date.now());
}

/**
 * 获取阶段耗时
 */
function getStageElapsed(stage: string): string {
  const start = stageTimers.get(stage);
  if (!start) return '';
  return ((Date.now() - start) / 1000).toFixed(2);
}

/**
 * 主程序入口
 */
async function main(): Promise<void> {
  // 加载环境配置
  const config = getConfig();

  console.log('');
  logStageSeparator();
  console.log(chalk.bold('  高值耗材使用异常检测台账'));
  console.log(chalk.gray('  High-Value Consumable Anomaly Detector'));
  logStageSeparator();
  console.log('');

  let options: CLIOptions;

  // 解析CLI参数
  startStage('cli');
  try {
    options = parseAndValidate(process.argv);
    logProgress('CLI 参数解析完成', '初始化');
    if (options.verbose) {
      console.log(chalk.gray(`  - 手术数据: ${options.surgery}`));
      console.log(chalk.gray(`  - 耗材数据: ${options.supply}`));
      console.log(chalk.gray(`  - 映射表: ${options.mapping}`));
      console.log(chalk.gray(`  - 输出目录: ${options.output}`));
      console.log(chalk.gray(`  - 报告格式: ${options.format}`));
      console.log(chalk.gray(`  - 跳过规格校验: ${options.skipMapping}`));
      console.log(chalk.gray(`  - 纵向阈值倍数: ${config.longitudinalThresholdMultiplier}σ`));
      console.log(chalk.gray(`  - 横向阈值倍数: ${config.horizontalThresholdMultiplier}σ`));
      console.log(chalk.gray(`  - 降级阈值倍数: ${config.degradedThresholdMultiplier}σ`));
    }
  } catch (error) {
    logError(`参数解析失败: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  }

  const totalStartTime = Date.now();

  try {
    // ===== 阶段1: 加载数据 =====
    logStageTitle('阶段1: 加载数据');
    startStage('load');
    logSeparator();

    // 加载手术排台数据
    logProgress('正在加载手术排台数据...', '加载');
    const surgeryStartTime = Date.now();
    const surgeryRecords = await loadSurgeryRecords(options.surgery);
    logSuccess(`成功加载 ${surgeryRecords.length} 条手术记录 (${((Date.now() - surgeryStartTime) / 1000).toFixed(2)}s)`);

    // 加载耗材申领数据
    logProgress('正在加载耗材申领数据...', '加载');
    const supplyStartTime = Date.now();
    const supplyRecords = await loadSupplyRecords(options.supply);
    logSuccess(`成功加载 ${supplyRecords.length} 条耗材申领记录 (${((Date.now() - supplyStartTime) / 1000).toFixed(2)}s)`);

    // 加载映射表
    logProgress('正在加载耗材-手术映射表...', '加载');
    const mappingStartTime = Date.now();
    const mappingRecords = await loadMapping(options.mapping);
    logSuccess(`成功加载 ${mappingRecords.length} 条映射关系 (${((Date.now() - mappingStartTime) / 1000).toFixed(2)}s)`);

    // 统计非手术耗材数量
    const nonSurgeryCount = supplyRecords.filter(r => r.isNonSurgerySupply).length;
    if (nonSurgeryCount > 0) {
      logWarning(`其中 ${nonSurgeryCount} 条为非手术耗材（无关联手术日期）`);
    }

    logSeparator();
    console.log(chalk.gray(`  加载阶段耗时: ${getStageElapsed('load')}s`));
    console.log('');

    // ===== 阶段2: 计算基线 =====
    logStageTitle('阶段2: 计算基线统计');
    startStage('baseline');
    logSeparator();

    const baselineStartTime = Date.now();
    const { baselines, insufficientInfo } = computeAllBaselines(supplyRecords, mappingRecords);
    logSuccess(`计算得到 ${baselines.length} 组基线统计 (${((Date.now() - baselineStartTime) / 1000).toFixed(2)}s)`);

    // 显示样本不足的基线组信息
    if (insufficientInfo.length > 0) {
      const degradedGroups = insufficientInfo.filter(info => info.isDegraded);
      const skippedGroups = insufficientInfo.filter(info => !info.isDegraded);

      if (degradedGroups.length > 0) {
        logWarning(`⚠ 有 ${degradedGroups.length} 组基线样本不足（2-5条），已使用降级阈值（结果仅供参考）:`);
        if (options.verbose) {
          for (const info of degradedGroups.slice(0, 5)) {
            console.log(chalk.gray(`    - ${info.surgeryTypeCode} + ${info.supplyCode}: ${info.sampleCount} 条样本`));
          }
          if (degradedGroups.length > 5) {
            console.log(chalk.gray(`    ... 还有 ${degradedGroups.length - 5} 组`));
          }
        }
      }

      if (skippedGroups.length > 0) {
        logWarning(`有 ${skippedGroups.length} 组基线样本严重不足（<2条），已跳过:`);
        if (options.verbose) {
          for (const info of skippedGroups.slice(0, 5)) {
            console.log(chalk.gray(`    - ${info.surgeryTypeCode} + ${info.supplyCode}: ${info.sampleCount} 条样本`));
          }
          if (skippedGroups.length > 5) {
            console.log(chalk.gray(`    ... 还有 ${skippedGroups.length - 5} 组`));
          }
        }
      }
    }

    if (baselines.length === 0) {
      logWarning('未计算出任何基线，可能原因:');
      console.log(chalk.gray('    - 耗材申领记录与映射表无法关联'));
      console.log(chalk.gray('    - 样本数量不足（每组至少需要2条记录）'));
      console.log(chalk.gray('    - 所有耗材均为非手术耗材'));
    } else {
      // 显示基线摘要
      const avgSampleCount = baselines.reduce((sum, b) => sum + b.sampleCount, 0) / baselines.length;
      console.log(chalk.gray(`  - 平均每组基线样本数: ${avgSampleCount.toFixed(1)}`));
      const lowThreshold = baselines.map(b => b.thresholdHigh).reduce((a, b) => Math.min(a, b), Infinity).toFixed(2);
      const highThreshold = baselines.map(b => b.thresholdHigh).reduce((a, b) => Math.max(a, b), -Infinity).toFixed(2);
      console.log(chalk.gray(`  - 高危阈值范围: ${lowThreshold} ~ ${highThreshold}`));
    }

    logSeparator();
    console.log(chalk.gray(`  基线计算耗时: ${getStageElapsed('baseline')}s`));
    console.log('');

    // ===== 阶段3: 运行检测器 =====
    logStageTitle('阶段3: 运行异常检测器');
    startStage('detection');
    logSeparator();

    // 纵向异常检测
    logProgress('运行纵向用量异常检测器...', '检测');
    const longitudinalStartTime = Date.now();
    const longitudinalAnomalies = detectLongitudinalAnomalies(supplyRecords, baselines, mappingRecords);
    logSuccess(`发现 ${longitudinalAnomalies.length} 条纵向异常 (${((Date.now() - longitudinalStartTime) / 1000).toFixed(2)}s)`);

    // 横向科室对比检测
    logProgress('运行横向科室对比检测器...', '检测');
    const horizontalStartTime = Date.now();
    const horizontalAnomalies = detectHorizontalAnomalies(supplyRecords, baselines, mappingRecords);
    logSuccess(`发现 ${horizontalAnomalies.length} 条横向异常 (${((Date.now() - horizontalStartTime) / 1000).toFixed(2)}s)`);

    // 规格匹配检测（可选跳过）
    let specAnomalies: typeof longitudinalAnomalies = [];
    if (!options.skipMapping) {
      logProgress('运行规格匹配检测器...', '检测');
      const specStartTime = Date.now();
      specAnomalies = detectSpecAnomalies(supplyRecords, mappingRecords);
      logSuccess(`发现 ${specAnomalies.length} 条规格异常 (${((Date.now() - specStartTime) / 1000).toFixed(2)}s)`);
    } else {
      logWarning('已跳过规格匹配检测（--skip-mapping）');
    }

    logSeparator();
    console.log(chalk.gray(`  检测阶段耗时: ${getStageElapsed('detection')}s`));
    console.log('');

    // ===== 阶段4: 聚合异常 =====
    logStageTitle('阶段4: 聚合异常结果');
    startStage('aggregation');
    logSeparator();

    const aggregationStartTime = Date.now();
    const allAnomalies = aggregateAnomalies(
      longitudinalAnomalies,
      horizontalAnomalies,
      specAnomalies
    );
    logSuccess(`聚合后共 ${allAnomalies.length} 条唯一异常 (${((Date.now() - aggregationStartTime) / 1000).toFixed(2)}s)`);

    // 生成摘要
    const summary = getSummary(allAnomalies);
    console.log('');
    console.log(chalk.red(`    高危异常: ${summary.high} 条`));
    console.log(chalk.yellow(`    中危异常: ${summary.medium} 条`));
    console.log(chalk.green(`    低危异常: ${summary.low} 条`));

    if (summary.high > 0) {
      console.log('');
      logWarning(`检测到 ${summary.high} 条高危异常，请优先处理！`);
    }

    logSeparator();
    console.log(chalk.gray(`  聚合阶段耗时: ${getStageElapsed('aggregation')}s`));
    console.log('');

    // ===== 阶段5: 生成报告 =====
    logStageTitle('阶段5: 生成报告');
    startStage('report');
    logSeparator();

    // 生成JSON数据（始终生成，供HTML台账使用）
    logProgress('导出JSON数据...', '报告');
    const jsonStartTime = Date.now();
    const jsonOutputDir = path.join(options.output, 'json');
    const { anomaliesPath, summaryPath } = await exportAllJSON(allAnomalies, jsonOutputDir);
    logSuccess(`异常明细: ${anomaliesPath}`);
    logSuccess(`统计摘要: ${summaryPath}`);
    console.log(chalk.gray(`    JSON导出耗时: ${((Date.now() - jsonStartTime) / 1000).toFixed(2)}s`));

    // 生成PDF报告
    if (options.format === 'pdf' || options.format === 'both') {
      logProgress('生成PDF报告...', '报告');
      const pdfStartTime = Date.now();
      const pdfPath = path.join(options.output, 'anomaly-report.pdf');
      await generatePDF(allAnomalies, summary, pdfPath);
      logSuccess(`PDF报告: ${pdfPath}`);
      console.log(chalk.gray(`    PDF生成耗时: ${((Date.now() - pdfStartTime) / 1000).toFixed(2)}s`));
    }

    // 生成Excel报告
    if (options.format === 'excel' || options.format === 'both') {
      logProgress('生成Excel报告...', '报告');
      const excelStartTime = Date.now();
      const excelPath = path.join(options.output, 'anomaly-report.xlsx');
      await generateExcel(allAnomalies, summary, excelPath);
      logSuccess(`Excel报告: ${excelPath}`);
      console.log(chalk.gray(`    Excel生成耗时: ${((Date.now() - excelStartTime) / 1000).toFixed(2)}s`));
    }

    // 生成HTML台账（内嵌JSON数据）
    if (options.format === 'html' || options.format === 'both') {
      logProgress('生成HTML台账...', '报告');
      const htmlStartTime = Date.now();
      const htmlPath = path.join(options.output, 'anomaly-report.html');
      await generateStandaloneHTML(anomaliesPath, summaryPath, htmlPath);
      logSuccess(`HTML台账: ${htmlPath}`);
      console.log(chalk.gray(`    HTML生成耗时: ${((Date.now() - htmlStartTime) / 1000).toFixed(2)}s`));
    }

    logSeparator();
    console.log(chalk.gray(`  报告生成耗时: ${getStageElapsed('report')}s`));
    console.log('');

    // ===== 完成 =====
    const totalElapsed = ((Date.now() - totalStartTime) / 1000).toFixed(2);
    console.log('');
    logStageSeparator();
    console.log(chalk.bold.green('  ✓ 检测完成！'));
    console.log(chalk.gray(`    总耗时: ${totalElapsed} 秒`));
    console.log(chalk.gray(`    异常总数: ${summary.total} 条`));
    console.log(chalk.gray(`    报告输出目录: ${options.output}`));
    logStageSeparator();
    console.log('');

  } catch (error) {
    console.log('');
    logSeparator();
    logError(`执行过程中发生错误:`);
    console.log(chalk.red(`  ${error instanceof Error ? error.message : String(error)}`));
    if (options.verbose && error instanceof Error && error.stack) {
      console.log('');
      console.log(chalk.gray('  详细堆栈:'));
      console.log(chalk.gray(error.stack));
    }
    logSeparator();
    console.log('');
    process.exit(1);
  }
}

// 导出主函数供测试使用
export { main };

// 如果是直接运行此脚本，则执行主函数
if (require.main === module) {
  main().catch((error) => {
    console.error('未捕获的异常:', error);
    process.exit(1);
  });
}
