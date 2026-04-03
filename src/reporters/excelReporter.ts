/**
 * Excel 报告生成器
 * 使用 exceljs 生成高值耗材异常检测报告
 */

import * as ExcelJS from 'exceljs';
import * as fs from 'fs';
import * as path from 'path';
import { AnomalyRecord, AnomalySummary } from '../types';

/**
 * 检测方法中文映射
 */
function getDetectionMethodText(method: string): string {
  switch (method) {
    case 'longitudinal': return '纵向用量异常';
    case 'horizontal': return '横向科室对比';
    case 'spec_match': return '规格匹配异常';
    default: return method;
  }
}

/**
 * 风险等级中文映射
 */
function getRiskLevelText(level: string): string {
  switch (level) {
    case 'high': return '高危';
    case 'medium': return '中危';
    case 'low': return '低危';
    default: return level;
  }
}

/**
 * 生成 Excel 报告
 * @param anomalies 异常记录数组
 * @param summary 异常摘要
 * @param outputPath 输出文件路径
 */
export async function generateExcel(
  anomalies: AnomalyRecord[],
  summary: AnomalySummary,
  outputPath: string
): Promise<void> {
  // 确保输出目录存在
  const dir = path.dirname(outputPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  // 创建工作簿
  const workbook = new ExcelJS.Workbook();
  workbook.creator = '高值耗材异常检测系统';
  workbook.created = new Date();

  // 添加异常明细表
  addAnomalySheet(workbook, anomalies);

  // 添加科室统计表
  addDeptSummarySheet(workbook, summary);

  // 添加耗材统计表
  addSupplySummarySheet(workbook, summary);

  // 写入文件
  await workbook.xlsx.writeFile(outputPath);
  console.log(`Excel 报告已生成: ${outputPath}`);
}

/**
 * 添加异常明细表
 */
function addAnomalySheet(workbook: ExcelJS.Workbook, anomalies: AnomalyRecord[]): void {
  const sheet = workbook.addWorksheet('异常明细', {
    views: [{ state: 'frozen', xSplit: 0, ySplit: 1 }],
  });

  // 设置列宽
  sheet.columns = [
    { header: '序号', key: 'seq', width: 6 },
    { header: '科室代码', key: 'deptCode', width: 10 },
    { header: '科室名称', key: 'deptName', width: 12 },
    { header: '耗材编码', key: 'supplyCode', width: 12 },
    { header: '耗材名称', key: 'supplyName', width: 20 },
    { header: '规格', key: 'spec', width: 15 },
    { header: '手术类型', key: 'surgeryTypeName', width: 15 },
    { header: '检测方法', key: 'detectionMethod', width: 12 },
    { header: '检测日期', key: 'detectionDate', width: 12 },
    { header: '实测值', key: 'actualValue', width: 10 },
    { header: '基线值', key: 'baselineValue', width: 10 },
    { header: '偏离度', key: 'deviation', width: 10 },
    { header: '风险等级', key: 'riskLevel', width: 8 },
    { header: '异常原因', key: 'reason', width: 40 },
  ];

  // 设置表头样式
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1976D2' },
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
  headerRow.height = 20;

  // 添加数据行
  anomalies.forEach((anomaly, index) => {
    const row = sheet.addRow({
      seq: index + 1,
      deptCode: anomaly.deptCode,
      deptName: anomaly.deptName,
      supplyCode: anomaly.supplyCode,
      supplyName: anomaly.supplyName,
      spec: anomaly.spec,
      surgeryTypeName: anomaly.surgeryTypeName,
      detectionMethod: getDetectionMethodText(anomaly.detectionMethod),
      detectionDate: anomaly.detectionDate,
      actualValue: anomaly.actualValue,
      baselineValue: anomaly.baselineValue,
      deviation: `${anomaly.deviation > 0 ? '+' : ''}${(anomaly.deviation * 100).toFixed(1)}%`,
      riskLevel: getRiskLevelText(anomaly.riskLevel),
      reason: anomaly.reason,
    });

    // 设置风险等级颜色
    const riskCell = row.getCell('riskLevel');
    switch (anomaly.riskLevel) {
      case 'high':
        riskCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFFCDD2' }, // 浅红色
        };
        riskCell.font = { color: { argb: 'FFD32F2F' }, bold: true };
        break;
      case 'medium':
        riskCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFFF8E1' }, // 浅黄色
        };
        riskCell.font = { color: { argb: 'FFF57C00' }, bold: true };
        break;
      case 'low':
        riskCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFE8F5E9' }, // 浅绿色
        };
        riskCell.font = { color: { argb: 'FF388E3C' }, bold: true };
        break;
    }

    // 偏离度单元格着色（正值偏高危用红色）
    const deviationCell = row.getCell('deviation');
    if (anomaly.deviation > 0.5) {
      deviationCell.font = { color: { argb: 'FFD32F2F' } };
    } else if (anomaly.deviation > 0.2) {
      deviationCell.font = { color: { argb: 'FFF57C00' } };
    }

    // 交替行颜色
    if (index % 2 === 1) {
      row.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF5F5F5' },
      };
    }

    // 数值列右对齐
    row.getCell('actualValue').alignment = { horizontal: 'right' };
    row.getCell('baselineValue').alignment = { horizontal: 'right' };
    row.getCell('deviation').alignment = { horizontal: 'right' };
    row.getCell('riskLevel').alignment = { horizontal: 'center' };
  });

  // 添加自动筛选
  sheet.autoFilter = {
    from: 'A1',
    to: `N${Math.min(anomalies.length + 1, 1000)}`,
  };
}

/**
 * 添加科室统计表
 */
function addDeptSummarySheet(workbook: ExcelJS.Workbook, summary: AnomalySummary): void {
  const sheet = workbook.addWorksheet('科室统计', {
    views: [{ state: 'frozen', xSplit: 0, ySplit: 1 }],
  });

  // 设置列宽
  sheet.columns = [
    { header: '科室代码', key: 'deptCode', width: 10 },
    { header: '科室名称', key: 'deptName', width: 15 },
    { header: '异常总数', key: 'total', width: 10 },
    { header: '高危数', key: 'high', width: 8 },
    { header: '中危数', key: 'medium', width: 8 },
    { header: '低危数', key: 'low', width: 8 },
    { header: '高危占比', key: 'highRatio', width: 10 },
    { header: '风险评估', key: 'riskAssessment', width: 12 },
  ];

  // 设置表头样式
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1976D2' },
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
  headerRow.height = 20;

  // 添加数据行
  const deptStats = Object.values(summary.byDept);
  deptStats.forEach((dept, index) => {
    const highRatio = dept.total > 0 ? (dept.high / dept.total * 100).toFixed(1) : '0.0';
    let riskAssessment = '正常';
    if (dept.high > 0) {
      riskAssessment = '高风险';
    } else if (dept.medium > 0) {
      riskAssessment = '中风险';
    } else if (dept.low > 0) {
      riskAssessment = '低风险';
    }

    const row = sheet.addRow({
      deptCode: dept.deptCode,
      deptName: dept.deptName,
      total: dept.total,
      high: dept.high,
      medium: dept.medium,
      low: dept.low,
      highRatio: `${highRatio}%`,
      riskAssessment,
    });

    // 风险评估着色
    const riskCell = row.getCell('riskAssessment');
    switch (riskAssessment) {
      case '高风险':
        riskCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFFCDD2' },
        };
        riskCell.font = { color: { argb: 'FFD32F2F' }, bold: true };
        break;
      case '中风险':
        riskCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFFF8E1' },
        };
        riskCell.font = { color: { argb: 'FFF57C00' }, bold: true };
        break;
      case '低风险':
        riskCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFE8F5E9' },
        };
        riskCell.font = { color: { argb: 'FF388E3C' }, bold: true };
        break;
    }

    // 高危数列红色
    if (dept.high > 0) {
      row.getCell('high').font = { color: { argb: 'FFD32F2F' }, bold: true };
    }

    // 交替行颜色
    if (index % 2 === 1) {
      row.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF5F5F5' },
      };
    }
  });

  // 添加自动筛选
  sheet.autoFilter = {
    from: 'A1',
    to: `H${Math.min(deptStats.length + 1, 100)}`,
  };

  // 添加数据条（Data Bars）作为可视化替代方案
  // ExcelJS 支持通过条件格式添加数据条
  if (deptStats.length > 0) {
    // 添加数据可视化说明行
    const visualRow = deptStats.length + 2;
    sheet.getCell(`A${visualRow}`).value = '异常分布可视化';
    sheet.getCell(`A${visualRow}`).font = { bold: true, size: 11 };

    // 在高危数列添加数据条
    const highCol = sheet.getColumn('high');
    const highColLetter = 'D'; // 高危数列的位置
    deptStats.forEach((dept, index) => {
      const rowNum = index + 2;
      const cell = sheet.getCell(`${highColLetter}${rowNum}`);
      // 添加颜色渐变表示风险程度（使用填充色作为替代）
      if (dept.high > 0) {
        const intensity = Math.min(dept.high / 10, 1); // 归一化
        const red = Math.round(255);
        const green = Math.round(205 * (1 - intensity) + 50 * intensity);
        const blue = Math.round(210 * (1 - intensity) + 50 * intensity);
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: `FF${red.toString(16).padStart(2,'0')}${green.toString(16).padStart(2,'0')}${blue.toString(16).padStart(2,'0')}` },
        };
      }
    });
  }
}

/**
 * 添加耗材统计表
 */
function addSupplySummarySheet(workbook: ExcelJS.Workbook, summary: AnomalySummary): void {
  const sheet = workbook.addWorksheet('耗材统计', {
    views: [{ state: 'frozen', xSplit: 0, ySplit: 1 }],
  });

  // 设置列宽
  sheet.columns = [
    { header: '耗材编码', key: 'supplyCode', width: 12 },
    { header: '耗材名称', key: 'supplyName', width: 20 },
    { header: '异常总数', key: 'total', width: 10 },
    { header: '高危数', key: 'high', width: 8 },
    { header: '中危数', key: 'medium', width: 8 },
    { header: '低危数', key: 'low', width: 8 },
    { header: '高危占比', key: 'highRatio', width: 10 },
    { header: '风险评估', key: 'riskAssessment', width: 12 },
  ];

  // 设置表头样式
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1976D2' },
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
  headerRow.height = 20;

  // 添加数据行
  const supplyStats = Object.values(summary.bySupply);
  supplyStats.forEach((supply, index) => {
    const highRatio = supply.total > 0 ? (supply.high / supply.total * 100).toFixed(1) : '0.0';
    let riskAssessment = '正常';
    if (supply.high > 0) {
      riskAssessment = '高风险';
    } else if (supply.medium > 0) {
      riskAssessment = '中风险';
    } else if (supply.low > 0) {
      riskAssessment = '低风险';
    }

    const row = sheet.addRow({
      supplyCode: supply.supplyCode,
      supplyName: supply.supplyName,
      total: supply.total,
      high: supply.high,
      medium: supply.medium,
      low: supply.low,
      highRatio: `${highRatio}%`,
      riskAssessment,
    });

    // 风险评估着色
    const riskCell = row.getCell('riskAssessment');
    switch (riskAssessment) {
      case '高风险':
        riskCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFFCDD2' },
        };
        riskCell.font = { color: { argb: 'FFD32F2F' }, bold: true };
        break;
      case '中风险':
        riskCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFFF8E1' },
        };
        riskCell.font = { color: { argb: 'FFF57C00' }, bold: true };
        break;
      case '低风险':
        riskCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFE8F5E9' },
        };
        riskCell.font = { color: { argb: 'FF388E3C' }, bold: true };
        break;
    }

    // 高危数列红色
    if (supply.high > 0) {
      row.getCell('high').font = { color: { argb: 'FFD32F2F' }, bold: true };
    }

    // 交替行颜色
    if (index % 2 === 1) {
      row.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF5F5F5' },
      };
    }
  });

  // 添加自动筛选
  sheet.autoFilter = {
    from: 'A1',
    to: `H${Math.min(supplyStats.length + 1, 100)}`,
  };
}