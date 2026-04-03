/**
 * 横向科室对比检测器
 * 检测同手术类型不同科室的耗材用量横向对比：
 * 计算各科室平均耗材用量，标记用量明显高于平均值的科室（偏离度>1σ），
 * 生成科室横向对比异常报告。
 *
 * - 高危：> overall_avg + 2σ
 * - 中危：> overall_avg + 1.5σ
 * - 低危：> overall_avg + 1σ
 */

import * as ss from 'simple-statistics';
import {
  SupplyRequisition,
  AnomalyRecord,
  RiskLevel,
  DetectionMethod,
  SupplySurgeryMapping
} from '../../types';

let anomalyIdCounter = 1;

function generateAnomalyId(): string {
  return `HORZ-${Date.now()}-${anomalyIdCounter++}`;
}

/**
 * 构建耗材编码 -> 手术类型编码 的索引
 */
function buildSupplyMappingIndex(mapping: SupplySurgeryMapping[]): Map<string, string> {
  const index = new Map<string, string>();
  for (const m of mapping) {
    index.set(m.supplyCode, m.surgeryTypeCode);
  }
  return index;
}

/**
 * 按 (手术类型编码, 耗材编码, 科室代码) 分组，计算各科室的平均用量
 */
interface DeptGroupedData {
  surgeryTypeCode: string;
  supplyCode: string;
  deptCode: string;
  deptName: string;
  quantities: number[];
  deptAvg: number;
}

/**
 * 按 (手术类型编码, 耗材编码) 分组，计算全局均值和标准差
 */
interface OverallStats {
  surgeryTypeCode: string;
  supplyCode: string;
  overallAvg: number;
  overallStddev: number;
  deptAverages: number[]; // 各科室平均值，用于计算整体标准差
}

function groupByDept(
  records: SupplyRequisition[],
  mapping: SupplySurgeryMapping[]
): DeptGroupedData[] {
  const mappingIndex = buildSupplyMappingIndex(mapping);

  // 按 (手术类型, 耗材, 科室) 分组
  const grouped = new Map<string, {
    surgeryTypeCode: string;
    supplyCode: string;
    deptCode: string;
    deptName: string;
    quantities: number[];
  }>();

  for (const record of records) {
    // 跳过非手术耗材
    if (record.isNonSurgerySupply) {
      continue;
    }

    const surgeryTypeCode = mappingIndex.get(record.supplyCode);
    if (!surgeryTypeCode) {
      continue;
    }

    const key = `${surgeryTypeCode}|${record.supplyCode}|${record.deptCode}`;
    if (!grouped.has(key)) {
      grouped.set(key, {
        surgeryTypeCode,
        supplyCode: record.supplyCode,
        deptCode: record.deptCode,
        deptName: record.deptName,
        quantities: [],
      });
    }
    grouped.get(key)!.quantities.push(record.quantity);
  }

  // 计算各科室平均值
  const result: DeptGroupedData[] = [];
  for (const [, data] of grouped) {
    result.push({
      ...data,
      deptAvg: ss.mean(data.quantities),
    });
  }

  return result;
}

function computeOverallStats(deptGroups: DeptGroupedData[]): OverallStats[] {
  // 按 (手术类型, 耗材) 分组
  const bySurgerySupply = new Map<string, DeptGroupedData[]>();

  for (const dept of deptGroups) {
    const key = `${dept.surgeryTypeCode}|${dept.supplyCode}`;
    if (!bySurgerySupply.has(key)) {
      bySurgerySupply.set(key, []);
    }
    bySurgerySupply.get(key)!.push(dept);
  }

  const results: OverallStats[] = [];
  for (const [key, depts] of bySurgerySupply) {
    const parts = key.split('|');
    const surgeryTypeCode = parts[0] ?? '';
    const supplyCode = parts[1] ?? '';
    const deptAverages = depts.map(d => d.deptAvg);
    const overallAvg = ss.mean(deptAverages);
    const overallStddev = deptAverages.length >= 2
      ? ss.standardDeviation(deptAverages)
      : 0;

    results.push({
      surgeryTypeCode,
      supplyCode,
      overallAvg,
      overallStddev,
      deptAverages,
    });
  }

  return results;
}

function getRiskLevelFromDeviation(deviation: number): RiskLevel | null {
  if (deviation > 2) {
    return 'high';
  } else if (deviation > 1.5) {
    return 'medium';
  } else if (deviation > 1) {
    return 'low';
  }
  return null;
}

function generateReason(
  deptName: string,
  supplyName: string,
  surgeryTypeCode: string,
  deptAvg: number,
  overallAvg: number,
  deviation: number,
  riskLevel: RiskLevel
): string {
  const riskDesc = riskLevel === 'high' ? '高危' : riskLevel === 'medium' ? '中危' : '低危';
  const deviationPercent = Math.round(Math.abs(deviation) * 100);
  const baseDesc = `科室「${deptName}」申领「${supplyName}」平均用量${Math.round(deptAvg * 100) / 100}单位，高于全院该耗材平均用量${Math.round(overallAvg * 100) / 100}单位，偏离度${deviationPercent}%`;

  if (riskLevel === 'high') {
    return `${baseDesc}，触发高危阈值（全院均值+2σ），该科室用量显著高于同类科室，建议重点核查。`;
  } else if (riskLevel === 'medium') {
    return `${baseDesc}，触发中危阈值（全院均值+1.5σ），该科室用量偏高，建议关注。`;
  } else {
    return `${baseDesc}，触发低危阈值（全院均值+1σ），建议作为预警关注。`;
  }
}

/**
 * 检测横向科室对比异常
 * @param supplyRecords 耗材申领记录
 * @param baselines 基线统计数组（用于获取 supplyCode -> surgeryTypeCode 映射）
 * @param mapping 耗材-手术映射表
 * @returns 异常记录数组
 */
export function detectHorizontalAnomalies(
  supplyRecords: SupplyRequisition[],
  baselines: { surgeryTypeCode: string; supplyCode: string }[],
  mapping: SupplySurgeryMapping[]
): AnomalyRecord[] {
  // 构建 (surgeryTypeCode, supplyCode) 集合，用于过滤有基线的组合
  const validPairs = new Set<string>();
  for (const b of baselines) {
    validPairs.add(`${b.surgeryTypeCode}|${b.supplyCode}`);
  }

  // 构建 supplyCode -> surgeryTypeName 映射
  const supplyToSurgeryName = new Map<string, string>();
  for (const m of mapping) {
    if (!supplyToSurgeryName.has(m.supplyCode)) {
      supplyToSurgeryName.set(m.supplyCode, m.surgeryTypeCode); // 用手术类型编码作为名称
    }
  }

  // 按科室分组
  const deptGroups = groupByDept(supplyRecords, mapping);

  // 计算全局统计
  const overallStats = computeOverallStats(deptGroups);
  const overallStatsMap = new Map<string, OverallStats>();
  for (const stats of overallStats) {
    overallStatsMap.set(`${stats.surgeryTypeCode}|${stats.supplyCode}`, stats);
  }

  const anomalies: AnomalyRecord[] = [];
  const today = new Date().toISOString().split('T')[0] as string;

  for (const dept of deptGroups) {
    // 检查是否有有效的全局统计
    const statsKey = `${dept.surgeryTypeCode}|${dept.supplyCode}`;
    const overallStats = overallStatsMap.get(statsKey);
    if (!overallStats || overallStats.overallStddev === 0) {
      continue;
    }

    // 计算偏离度
    const deviation = (dept.deptAvg - overallStats.overallAvg) / overallStats.overallStddev;

    // 判断风险等级（只关注偏高的情况）
    const riskLevel = getRiskLevelFromDeviation(deviation);
    if (!riskLevel) {
      continue; // 无异常
    }

    const anomaly: AnomalyRecord = {
      id: generateAnomalyId(),
      deptCode: dept.deptCode,
      deptName: dept.deptName,
      supplyCode: dept.supplyCode,
      supplyName: dept.supplyCode, // 用编码代替名称，后续可从 mapping 获取
      spec: '',
      surgeryTypeCode: dept.surgeryTypeCode,
      surgeryTypeName: dept.surgeryTypeCode,
      detectionMethod: 'horizontal' as DetectionMethod,
      actualValue: Math.round(dept.deptAvg * 100) / 100,
      baselineValue: Math.round(overallStats.overallAvg * 100) / 100,
      deviation: Math.round(deviation * 100) / 100,
      riskLevel,
      detectionDate: today,
      reason: generateReason(
        dept.deptName,
        dept.supplyCode,
        dept.surgeryTypeCode,
        dept.deptAvg,
        overallStats.overallAvg,
        deviation,
        riskLevel
      ),
    };

    anomalies.push(anomaly);
  }

  return anomalies;
}
