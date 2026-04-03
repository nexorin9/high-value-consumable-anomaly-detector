/**
 * 基线统计引擎
 * 按手术类型+耗材编码建立用量基线统计（均值、标准差、中位数、样本数、上下限阈值）
 */

import * as ss from 'simple-statistics';
import { SupplyRequisition, SupplySurgeryMapping, BaselineStats } from '../types';

/**
 * 基线样本不足信息，用于记录哪些组因样本不足被降级处理
 */
export interface BaselineInsufficientInfo {
  surgeryTypeCode: string;
  supplyCode: string;
  sampleCount: number;
  isDegraded: boolean; // true: 2-5样本(降级处理), false: <2样本(跳过)
}

/**
 * 按手术类型和耗材编码分组历史用量
 * @param records 耗材申领记录
 * @param mapping 耗材-手术映射表
 * @returns Map<手术类型编码, Map<耗材编码, 数量数组>>
 */
export function groupBySurgeryType(
  records: SupplyRequisition[],
  mapping: SupplySurgeryMapping[]
): Map<string, Map<string, number[]>> {
  // 构建映射表索引：耗材编码 -> 手术类型编码
  const supplyToSurgeryMap = new Map<string, string>();
  for (const m of mapping) {
    supplyToSurgeryMap.set(m.supplyCode, m.surgeryTypeCode);
  }

  // 按(手术类型, 耗材)分组
  const grouped = new Map<string, Map<string, number[]>>();

  for (const record of records) {
    // 跳过非手术耗材
    if (record.isNonSurgerySupply) {
      continue;
    }

    const surgeryTypeCode = supplyToSurgeryMap.get(record.supplyCode);
    if (!surgeryTypeCode) {
      continue; // 没有映射关系的耗材跳过
    }

    if (!grouped.has(surgeryTypeCode)) {
      grouped.set(surgeryTypeCode, new Map<string, number[]>());
    }

    const bySupply = grouped.get(surgeryTypeCode)!;
    if (!bySupply.has(record.supplyCode)) {
      bySupply.set(record.supplyCode, []);
    }

    bySupply.get(record.supplyCode)!.push(record.quantity);
  }

  return grouped;
}

/**
 * 计算单个 (手术类型, 耗材) 的基线统计
 * @param surgeryTypeCode 手术类型编码
 * @param supplyCode 耗材编码
 * @param quantities 数量数组
 * @param minSampleCountForFull 完整计算的最小样本数（默认5）
 * @returns 基线统计（样本不足时为null）
 */
function computeBaseline(
  surgeryTypeCode: string,
  supplyCode: string,
  quantities: number[],
  minSampleCountForFull: number = 5
): { stats: BaselineStats | null; insufficientInfo: BaselineInsufficientInfo | null } {
  if (quantities.length < 2) {
    // 样本数不足2个时，无法计算标准差，返回 null
    return {
      stats: null,
      insufficientInfo: {
        surgeryTypeCode,
        supplyCode,
        sampleCount: quantities.length,
        isDegraded: false,
      },
    };
  }

  const mean = ss.mean(quantities);
  const stddev = ss.standardDeviation(quantities);
  const median = ss.median(quantities);
  const sampleCount = quantities.length;

  // 样本数不足5个时使用降级阈值（标准差估计可能不准）
  const isDegraded = sampleCount < minSampleCountForFull;

  // 计算各等级阈值：降级模式下使用更宽松的阈值（标准差可能估计不准）
  // 正常模式: mean + 2σ (高危), mean + 1.5σ (中危), mean + 1σ (低危)
  // 降级模式: mean + 2.5σ (高危), mean + 2σ (中危), mean + 1.5σ (低危)
  let thresholdHigh: number;
  let thresholdMedium: number;
  let thresholdLow: number;

  if (isDegraded) {
    thresholdHigh = mean + 2.5 * stddev;
    thresholdMedium = mean + 2 * stddev;
    thresholdLow = mean + 1.5 * stddev;
  } else {
    thresholdHigh = mean + 2 * stddev;
    thresholdMedium = mean + 1.5 * stddev;
    thresholdLow = mean + 1 * stddev;
  }

  return {
    stats: {
      surgeryTypeCode,
      supplyCode,
      mean,
      stddev,
      median,
      sampleCount,
      thresholdHigh,
      thresholdMedium,
      thresholdLow,
    },
    insufficientInfo: isDegraded ? {
      surgeryTypeCode,
      supplyCode,
      sampleCount,
      isDegraded: true,
    } : null,
  };
}

/**
 * 计算告警阈值
 * @param stats 基线统计
 * @param multiplier 乘数（1=低危, 1.5=中危, 2=高危）
 */
export function getThreshold(stats: BaselineStats, multiplier: number): number {
  return stats.mean + multiplier * stats.stddev;
}

/**
 * 计算所有基线统计
 * @param records 耗材申领记录
 * @param mapping 耗材-手术映射表
 * @param minSampleCountForFull 完整计算的最小样本数（默认5，低于此值会降级处理）
 * @returns 基线统计数组
 */
export function computeAllBaselines(
  records: SupplyRequisition[],
  mapping: SupplySurgeryMapping[],
  minSampleCountForFull: number = 5
): { baselines: BaselineStats[]; insufficientInfo: BaselineInsufficientInfo[] } {
  const grouped = groupBySurgeryType(records, mapping);
  const baselines: BaselineStats[] = [];
  const insufficientInfo: BaselineInsufficientInfo[] = [];

  for (const [surgeryTypeCode, bySupply] of grouped) {
    for (const [supplyCode, quantities] of bySupply) {
      if (quantities.length < 2) {
        // 样本数不足2个时，记录并跳过
        insufficientInfo.push({
          surgeryTypeCode,
          supplyCode,
          sampleCount: quantities.length,
          isDegraded: false,
        });
        continue;
      }
      const { stats, insufficientInfo: info } = computeBaseline(
        surgeryTypeCode,
        supplyCode,
        quantities,
        minSampleCountForFull
      );
      if (stats) {
        baselines.push(stats);
      }
      if (info) {
        insufficientInfo.push(info);
      }
    }
  }

  return { baselines, insufficientInfo };
}

/**
 * 根据基线判断异常风险等级
 * @param actualValue 实测值
 * @param baseline 基线统计
 * @returns 风险等级 ('high' | 'medium' | 'low' | null)
 */
export function getRiskLevel(
  actualValue: number,
  baseline: BaselineStats
): 'high' | 'medium' | 'low' | null {
  if (actualValue > baseline.thresholdHigh) {
    return 'high';
  } else if (actualValue > baseline.thresholdMedium) {
    return 'medium';
  } else if (actualValue > baseline.thresholdLow) {
    return 'low';
  }
  return null; // 无异常
}

/**
 * 计算偏离度
 * @param actualValue 实测值
 * @param baseline 基线统计
 * @returns 偏离度 (actual - mean) / stddev
 */
export function getDeviation(actualValue: number, baseline: BaselineStats): number {
  if (baseline.stddev === 0) {
    return 0;
  }
  return (actualValue - baseline.mean) / baseline.stddev;
}