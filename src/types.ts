/**
 * 高值耗材使用异常检测台账 - 核心数据模型
 */

// 手术排台记录
export interface SurgeryRecord {
  surgeryDate: string;        // 手术日期 (YYYY-MM-DD)
  surgeryTypeCode: string;     // 手术类型编码
  surgeryTypeName: string;     // 手术类型名称
  deptCode: string;            // 科室代码
  deptName: string;            // 科室名称
  surgeon: string;             // 主刀医生
  operatingRoom: string;       // 手术间
}

// 耗材申领记录
export interface SupplyRequisition {
  requisitionDate: string;     // 申领日期 (YYYY-MM-DD)
  deptCode: string;            // 科室代码
  deptName: string;            // 科室名称
  supplyCode: string;          // 耗材编码
  supplyName: string;          // 耗材名称
  spec: string;                 // 规格
  unit: string;                 // 单位
  quantity: number;             // 数量
  linkedSurgeryDate?: string;   // 关联手术日期 (YYYY-MM-DD)，可选
  isNonSurgerySupply: boolean;  // 是否为非手术耗材（无关联手术日期）
}

// 耗材-手术映射表
export interface SupplySurgeryMapping {
  surgeryTypeCode: string;     // 手术类型编码
  supplyCode: string;          // 耗材编码
  supplyName: string;           // 耗材名称
  spec: string;                 // 规格
  recommendedMin: number;        // 推荐用量最小值
  recommendedMax: number;        // 推荐用量最大值
}

// 基线统计
export interface BaselineStats {
  surgeryTypeCode: string;      // 手术类型编码
  supplyCode: string;           // 耗材编码
  mean: number;                 // 均值
  stddev: number;               // 标准差
  median: number;               // 中位数
  sampleCount: number;          // 样本数
  thresholdHigh: number;        // 高危阈值 (mean + 2*stddev)
  thresholdMedium: number;      // 中危阈值 (mean + 1.5*stddev)
  thresholdLow: number;         // 低危阈值 (mean + 1*stddev)
}

// 风险等级
export type RiskLevel = 'high' | 'medium' | 'low';

// 检测方法
export type DetectionMethod = 'longitudinal' | 'horizontal' | 'spec_match';

// 异常记录
export interface AnomalyRecord {
  id: string;                  // 异常唯一ID
  deptCode: string;            // 科室代码
  deptName: string;            // 科室名称
  supplyCode: string;          // 耗材编码
  supplyName: string;           // 耗材名称
  spec: string;                // 规格
  surgeryTypeCode: string;      // 手术类型编码
  surgeryTypeName: string;      // 手术类型名称
  detectionMethod: DetectionMethod; // 检测方法
  actualValue: number;         // 实测值
  baselineValue: number;       // 基线值
  deviation: number;           // 偏离度
  riskLevel: RiskLevel;        // 风险等级
  detectionDate: string;       // 检测日期
  reason: string;              // 异常原因描述
}

// 异常摘要
export interface AnomalySummary {
  total: number;               // 异常总数
  high: number;                // 高危数量
  medium: number;              // 中危数量
  low: number;                 // 低危数量
  byDept: Record<string, DeptAnomalyStats>;   // 按科室统计
  bySupply: Record<string, SupplyAnomalyStats>; // 按耗材统计
}

// 科室级异常统计
export interface DeptAnomalyStats {
  deptCode: string;
  deptName: string;
  total: number;
  high: number;
  medium: number;
  low: number;
}

// 耗材级异常统计
export interface SupplyAnomalyStats {
  supplyCode: string;
  supplyName: string;
  total: number;
  high: number;
  medium: number;
  low: number;
}

// 科室横向对比统计
export interface Dept横向Stats {
  surgeryTypeCode: string;
  supplyCode: string;
  deptCode: string;
  deptName: string;
  deptAvg: number;
  overallAvg: number;
  overallStddev: number;
  deviation: number;
  riskLevel: RiskLevel;
}

// CLI 参数
export interface CLIOptions {
  surgery: string;             // 手术数据 CSV 路径
  supply: string;               // 耗材数据 CSV 路径
  mapping: string;              // 映射表 CSV 路径
  output: string;               // 输出目录
  format: 'pdf' | 'html' | 'excel' | 'both'; // 报告格式
  verbose?: boolean;            // 详细输出
  skipMapping?: boolean;       // 跳过规格校验
}
