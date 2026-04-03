/**
 * 异常聚合引擎
 * 汇总三大检测器结果，去重，按风险等级排序，生成异常摘要
 */

import { AnomalyRecord, AnomalySummary, DeptAnomalyStats, SupplyAnomalyStats } from '../types';

/**
 * 生成异常记录的唯一标识键
 * 用于去重判断：同科室+同耗材+同日期+同检测方法=重复
 */
function getAnomalyKey(record: AnomalyRecord): string {
  return `${record.deptCode}|${record.supplyCode}|${record.detectionDate}|${record.detectionMethod}`;
}

/**
 * 聚合多个检测器的异常结果
 * @param longitudinalAnomalies 纵向异常检测结果
 * @param horizontalAnomalies 横向科室对比检测结果
 * @param specAnomalies 规格匹配检测结果
 * @returns 去重并按风险等级降序排序的异常记录数组
 */
export function aggregateAnomalies(
  longitudinalAnomalies: AnomalyRecord[],
  horizontalAnomalies: AnomalyRecord[],
  specAnomalies: AnomalyRecord[]
): AnomalyRecord[] {
  // 合并所有异常记录
  const allAnomalies = [
    ...longitudinalAnomalies,
    ...horizontalAnomalies,
    ...specAnomalies,
  ];

  // 去重：使用 Map 按唯一键存储
  const uniqueAnomalies = new Map<string, AnomalyRecord>();
  for (const anomaly of allAnomalies) {
    const key = getAnomalyKey(anomaly);
    // 如果已存在，保留风险等级更高的（high > medium > low）
    if (uniqueAnomalies.has(key)) {
      const existing = uniqueAnomalies.get(key)!;
      const existingPriority = getRiskPriority(existing.riskLevel);
      const newPriority = getRiskPriority(anomaly.riskLevel);
      if (newPriority > existingPriority) {
        uniqueAnomalies.set(key, anomaly);
      }
    } else {
      uniqueAnomalies.set(key, anomaly);
    }
  }

  // 转换为数组并按风险等级降序排序
  const result = Array.from(uniqueAnomalies.values());
  result.sort((a, b) => {
    // 按风险等级排序：high > medium > low
    const priorityA = getRiskPriority(a.riskLevel);
    const priorityB = getRiskPriority(b.riskLevel);
    if (priorityA !== priorityB) {
      return priorityB - priorityA;
    }
    // 相同风险等级时，按偏离度降序
    return Math.abs(b.deviation) - Math.abs(a.deviation);
  });

  return result;
}

/**
 * 获取风险等级优先级（数值越大优先级越高）
 */
function getRiskPriority(riskLevel: string): number {
  switch (riskLevel) {
    case 'high': return 3;
    case 'medium': return 2;
    case 'low': return 1;
    default: return 0;
  }
}

/**
 * 生成异常摘要统计
 * @param anomalies 异常记录数组
 * @returns 异常摘要，包含高/中/低危数量、按科室统计、按耗材统计
 */
export function getSummary(anomalies: AnomalyRecord[]): AnomalySummary {
  // 统计高/中/低危数量
  let highCount = 0;
  let mediumCount = 0;
  let lowCount = 0;

  // 按科室统计
  const deptStatsMap = new Map<string, DeptAnomalyStats>();

  // 按耗材统计
  const supplyStatsMap = new Map<string, SupplyAnomalyStats>();

  for (const anomaly of anomalies) {
    // 风险等级计数
    switch (anomaly.riskLevel) {
      case 'high':
        highCount++;
        break;
      case 'medium':
        mediumCount++;
        break;
      case 'low':
        lowCount++;
        break;
    }

    // 按科室统计
    if (!deptStatsMap.has(anomaly.deptCode)) {
      deptStatsMap.set(anomaly.deptCode, {
        deptCode: anomaly.deptCode,
        deptName: anomaly.deptName,
        total: 0,
        high: 0,
        medium: 0,
        low: 0,
      });
    }
    const deptStats = deptStatsMap.get(anomaly.deptCode)!;
    deptStats.total++;
    switch (anomaly.riskLevel) {
      case 'high': deptStats.high++; break;
      case 'medium': deptStats.medium++; break;
      case 'low': deptStats.low++; break;
    }

    // 按耗材统计
    if (!supplyStatsMap.has(anomaly.supplyCode)) {
      supplyStatsMap.set(anomaly.supplyCode, {
        supplyCode: anomaly.supplyCode,
        supplyName: anomaly.supplyName,
        total: 0,
        high: 0,
        medium: 0,
        low: 0,
      });
    }
    const supplyStats = supplyStatsMap.get(anomaly.supplyCode)!;
    supplyStats.total++;
    switch (anomaly.riskLevel) {
      case 'high': supplyStats.high++; break;
      case 'medium': supplyStats.medium++; break;
      case 'low': supplyStats.low++; break;
    }
  }

  // 转换为对象
  const byDept: Record<string, DeptAnomalyStats> = {};
  for (const [code, stats] of deptStatsMap) {
    byDept[code] = stats;
  }

  const bySupply: Record<string, SupplyAnomalyStats> = {};
  for (const [code, stats] of supplyStatsMap) {
    bySupply[code] = stats;
  }

  return {
    total: anomalies.length,
    high: highCount,
    medium: mediumCount,
    low: lowCount,
    byDept,
    bySupply,
  };
}
