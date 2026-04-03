/**
 * 纵向异常检测器
 * 检测单项耗材用量是否超出其历史基线（均值+σ阈值）
 * - 高危：> mean + 2σ
 * - 中危：> mean + 1.5σ
 * - 低危：> mean + 1σ
 */

import { SupplyRequisition, BaselineStats, AnomalyRecord, RiskLevel, DetectionMethod, SupplySurgeryMapping } from '../../types';
import { getDeviation, getRiskLevel } from '../baselineEngine';

let anomalyIdCounter = 1;

function generateAnomalyId(): string {
  return `LONG-${Date.now()}-${anomalyIdCounter++}`;
}

/**
 * 构建 (手术类型编码+耗材编码) -> 基线统计 的索引
 */
function buildBaselineIndex(baselines: BaselineStats[]): Map<string, BaselineStats> {
  const index = new Map<string, BaselineStats>();
  for (const baseline of baselines) {
    const key = `${baseline.surgeryTypeCode}|${baseline.supplyCode}`;
    index.set(key, baseline);
  }
  return index;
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
 * 检测纵向异常
 * @param supplyRecords 耗材申领记录
 * @param baselines 基线统计数组
 * @param mapping 耗材-手术映射表（用于获取手术类型信息）
 * @returns 异常记录数组
 */
export function detectLongitudinalAnomalies(
  supplyRecords: SupplyRequisition[],
  baselines: BaselineStats[],
  mapping: SupplySurgeryMapping[]
): AnomalyRecord[] {
  const baselineIndex = buildBaselineIndex(baselines);
  const mappingIndex = buildSupplyMappingIndex(mapping);
  const anomalies: AnomalyRecord[] = [];
  const today = new Date().toISOString().split('T')[0] as string;

  for (const record of supplyRecords) {
    // 跳过非手术耗材（没有关联手术日期）
    if (record.isNonSurgerySupply) {
      continue;
    }

    // 从映射表获取手术类型编码
    const surgeryTypeCode = mappingIndex.get(record.supplyCode);
    if (!surgeryTypeCode) {
      continue; // 没有映射关系的耗材跳过
    }

    // 获取对应基线
    const baselineKey = `${surgeryTypeCode}|${record.supplyCode}`;
    const baseline = baselineIndex.get(baselineKey);
    if (!baseline) {
      continue; // 没有基线的耗材跳过
    }

    // 计算偏离度
    const deviation = getDeviation(record.quantity, baseline);

    // 判断风险等级
    const riskLevel = getRiskLevel(record.quantity, baseline);
    if (!riskLevel) {
      continue; // 无异常
    }

    // 生成异常原因描述
    const reason = generateReason(record, baseline, deviation, riskLevel);

    const anomaly: AnomalyRecord = {
      id: generateAnomalyId(),
      deptCode: record.deptCode,
      deptName: record.deptName,
      supplyCode: record.supplyCode,
      supplyName: record.supplyName,
      spec: record.spec,
      surgeryTypeCode: surgeryTypeCode,
      surgeryTypeName: surgeryTypeCode, // 映射表中无手术类型名称，用编码代替
      detectionMethod: 'longitudinal' as DetectionMethod,
      actualValue: record.quantity,
      baselineValue: Math.round(baseline.mean * 100) / 100,
      deviation: Math.round(deviation * 100) / 100,
      riskLevel: riskLevel as RiskLevel,
      detectionDate: today,
      reason,
    };

    anomalies.push(anomaly);
  }

  return anomalies;
}

/**
 * 生成异常原因描述
 */
function generateReason(
  record: SupplyRequisition,
  baseline: BaselineStats,
  deviation: number,
  riskLevel: RiskLevel
): string {
  const riskDesc = riskLevel === 'high' ? '高危' : riskLevel === 'medium' ? '中危' : '低危';
  const deviationPercent = Math.round(Math.abs(deviation) * 100);
  const baseDesc = `该科室申领「${record.supplyName}」${record.quantity}单位，超过同手术类型历史均值${Math.round(baseline.mean * 100) / 100}单位，偏离度${deviationPercent}%`;

  if (riskLevel === 'high') {
    return `${baseDesc}，触发高危阈值（均值+2σ），建议重点核查用量合理性。`;
  } else if (riskLevel === 'medium') {
    return `${baseDesc}，触发中危阈值（均值+1.5σ），建议关注是否有异常。`;
  } else {
    return `${baseDesc}，触发低危阈值（均值+1σ），建议作为预警关注。`;
  }
}