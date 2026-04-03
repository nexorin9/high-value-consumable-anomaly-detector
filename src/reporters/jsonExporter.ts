/**
 * JSON 数据导出器
 * 将异常结果导出为 JSON 文件，供 HTML 台账页面读取渲染
 */

import * as fs from 'fs';
import * as path from 'path';
import { AnomalyRecord, AnomalySummary } from '../types';
import { getSummary } from '../engines/anomalyAggregator';

/**
 * 确保输出目录存在
 */
function ensureOutputDir(outputPath: string): void {
  const dir = path.dirname(outputPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

/**
 * 导出异常记录为 JSON 文件
 * @param anomalies 异常记录数组
 * @param outputPath 输出文件路径
 */
export async function exportAnomaliesJSON(
  anomalies: AnomalyRecord[],
  outputPath: string
): Promise<void> {
  ensureOutputDir(outputPath);

  const jsonContent = JSON.stringify(anomalies, null, 2);
  await fs.promises.writeFile(outputPath, jsonContent, 'utf-8');
}

/**
 * 导出异常摘要为 JSON 文件
 * @param anomalies 异常记录数组
 * @param outputPath 输出文件路径
 */
export async function exportSummaryJSON(
  anomalies: AnomalyRecord[],
  outputPath: string
): Promise<void> {
  ensureOutputDir(outputPath);

  const summary: AnomalySummary = getSummary(anomalies);
  const jsonContent = JSON.stringify(summary, null, 2);
  await fs.promises.writeFile(outputPath, jsonContent, 'utf-8');
}

/**
 * 导出完整报告数据（包含异常明细和摘要）
 * @param anomalies 异常记录数组
 * @param outputDir 输出目录
 * @returns 包含文件路径信息的对象
 */
export async function exportAllJSON(
  anomalies: AnomalyRecord[],
  outputDir: string
): Promise<{ anomaliesPath: string; summaryPath: string }> {
  // 确保输出目录存在
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const anomaliesPath = path.join(outputDir, 'anomalies.json');
  const summaryPath = path.join(outputDir, 'summary.json');

  await exportAnomaliesJSON(anomalies, anomaliesPath);
  await exportSummaryJSON(anomalies, summaryPath);

  return { anomaliesPath, summaryPath };
}
