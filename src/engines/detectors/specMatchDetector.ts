/**
 * 规格匹配校验器
 * 检测耗材用量是否在推荐用量范围内：
 * - 高危：用量 < recommendedMin * 0.5 或用量 > recommendedMax * 1.5
 * - 中危：用量 < recommendedMin * 0.8 或用量 > recommendedMax * 1.2
 * - 低危：用量超出推荐范围但在上述阈值内
 */

import { SupplyRequisition, AnomalyRecord, RiskLevel, DetectionMethod, SupplySurgeryMapping } from '../../types';

let anomalyIdCounter = 1;

function generateAnomalyId(): string {
  return `SPEC-${Date.now()}-${anomalyIdCounter++}`;
}

/**
 * 规格映射项
 */
interface SpecMappingItem {
  min: number;
  max: number;
  supplyName: string;
  spec: string;
}

/**
 * 构建 (手术类型编码+耗材编码) -> 推荐用量范围 的索引
 */
function buildSpecMappingIndex(mapping: SupplySurgeryMapping[]): Map<string, SpecMappingItem> {
  const index = new Map<string, SpecMappingItem>();
  for (const m of mapping) {
    const key = `${m.surgeryTypeCode}|${m.supplyCode}`;
    index.set(key, {
      min: m.recommendedMin,
      max: m.recommendedMax,
      supplyName: m.supplyName,
      spec: m.spec,
    });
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
 * 根据偏离程度判断风险等级
 * @param quantity 实测用量
 * @param min 推荐最小值
 * @param max 推荐最大值
 * @returns 风险等级 ('high' | 'medium' | 'low' | null)
 */
function getRiskLevel(
  quantity: number,
  min: number,
  max: number
): 'high' | 'medium' | 'low' | null {
  // 在推荐范围内，无异常
  if (quantity >= min && quantity <= max) {
    return null;
  }

  // 低于最低推荐量
  if (quantity < min) {
    const ratio = min > 0 ? quantity / min : 0;
    if (ratio < 0.5) {
      return 'high';
    } else if (ratio < 0.8) {
      return 'medium';
    } else {
      return 'low';
    }
  }

  // 高于最高推荐量
  if (quantity > max) {
    const ratio = max > 0 ? quantity / max : Infinity;
    if (ratio > 1.5) {
      return 'high';
    } else if (ratio > 1.2) {
      return 'medium';
    } else {
      return 'low';
    }
  }

  return null;
}

/**
 * 检测规格匹配异常
 * @param supplyRecords 耗材申领记录
 * @param mapping 耗材-手术映射表
 * @returns 异常记录数组
 */
export function detectSpecAnomalies(
  supplyRecords: SupplyRequisition[],
  mapping: SupplySurgeryMapping[]
): AnomalyRecord[] {
  // 映射表为空则跳过规格校验
  if (!mapping || mapping.length === 0) {
    return [];
  }

  const specIndex = buildSpecMappingIndex(mapping);
  const supplyMappingIndex = buildSupplyMappingIndex(mapping);
  const anomalies: AnomalyRecord[] = [];
  const today = new Date().toISOString().split('T')[0] as string;

  for (const record of supplyRecords) {
    // 跳过非手术耗材（没有关联手术日期）
    if (record.isNonSurgerySupply) {
      continue;
    }

    // 从映射表获取手术类型编码
    const surgeryTypeCode = supplyMappingIndex.get(record.supplyCode);
    if (!surgeryTypeCode) {
      continue; // 没有映射关系的耗材跳过
    }

    // 获取推荐用量范围
    const specKey = `${surgeryTypeCode}|${record.supplyCode}`;
    const specInfo = specIndex.get(specKey);
    if (!specInfo) {
      continue; // 没有规格信息的耗材跳过
    }

    // 判断风险等级
    const riskLevel = getRiskLevel(record.quantity, specInfo.min, specInfo.max);
    if (!riskLevel) {
      continue; // 在推荐范围内，无异常
    }

    // 计算偏离度
    let deviation = 0;
    if (record.quantity < specInfo.min) {
      deviation = specInfo.min > 0 ? (record.quantity - specInfo.min) / specInfo.min : 0;
    } else if (record.quantity > specInfo.max) {
      deviation = specInfo.max > 0 ? (record.quantity - specInfo.max) / specInfo.max : 0;
    }
    deviation = Math.round(deviation * 100) / 100;

    // 生成异常原因描述
    const reason = generateReason(record, specInfo, deviation, riskLevel);

    const anomaly: AnomalyRecord = {
      id: generateAnomalyId(),
      deptCode: record.deptCode,
      deptName: record.deptName,
      supplyCode: record.supplyCode,
      supplyName: record.supplyName,
      spec: record.spec,
      surgeryTypeCode: surgeryTypeCode,
      surgeryTypeName: surgeryTypeCode, // 映射表中无手术类型名称，用编码代替
      detectionMethod: 'spec_match' as DetectionMethod,
      actualValue: record.quantity,
      baselineValue: specInfo.min === specInfo.max ? specInfo.min : (specInfo.min + specInfo.max) / 2,
      deviation,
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
  specInfo: SpecMappingItem,
  deviation: number,
  riskLevel: RiskLevel
): string {
  const riskDesc = riskLevel === 'high' ? '高危' : riskLevel === 'medium' ? '中危' : '低危';
  const deviationPercent = Math.round(Math.abs(deviation) * 100);

  if (record.quantity < specInfo.min) {
    const baseDesc = `该科室申领「${record.supplyName}」${record.quantity}单位，低于推荐用量范围[${specInfo.min}-${specInfo.max}]`;
    if (riskLevel === 'high') {
      return `${baseDesc}（仅为推荐最小值的${Math.round((record.quantity / specInfo.min) * 100)}%），偏离度${deviationPercent}%，触发高危阈值，建议核查是否存在漏计或串换规格。`;
    } else if (riskLevel === 'medium') {
      return `${baseDesc}（为推荐最小值的${Math.round((record.quantity / specInfo.min) * 100)}%），偏离度${deviationPercent}%，触发中危阈值，建议关注是否存在用量不足。`;
    } else {
      return `${baseDesc}，偏离度${deviationPercent}%，建议作为预警关注。`;
    }
  } else {
    const baseDesc = `该科室申领「${record.supplyName}」${record.quantity}单位，超出推荐用量范围[${specInfo.min}-${specInfo.max}]`;
    if (riskLevel === 'high') {
      return `${baseDesc}（为推荐最大值的${Math.round((record.quantity / specInfo.max) * 100)}%），偏离度${deviationPercent}%，触发高危阈值，建议重点核查是否存在过度使用。`;
    } else if (riskLevel === 'medium') {
      return `${baseDesc}（为推荐最大值的${Math.round((record.quantity / specInfo.max) * 100)}%），偏离度${deviationPercent}%，触发中危阈值，建议关注是否存在用量偏高。`;
    } else {
      return `${baseDesc}，偏离度${deviationPercent}%，建议作为预警关注。`;
    }
  }
}