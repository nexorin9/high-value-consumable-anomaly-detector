/**
 * 耗材申领数据 CSV 读取模块
 */

import * as fs from 'fs';
import { SupplyRequisition } from '../types';

/**
 * 解析日期字符串，支持 YYYY-MM-DD 和 YYYY/MM/DD 格式
 */
function parseDate(dateStr: string | undefined): string {
  if (!dateStr || dateStr.trim() === '') {
    return '';
  }
  const trimmed = dateStr.trim();
  return trimmed.replace(/\//g, '-');
}

/**
 * 解析数量字段，支持字符串千分位逗号
 * @param value 原始值
 * @returns 解析后的数字
 */
function parseQuantity(value: string | undefined): number {
  if (value === undefined || value === null || value.trim() === '') {
    return 0;
  }
  const cleaned = value.toString().trim().replace(/,/g, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

/**
 * 安全获取数组元素
 */
function safeGet(arr: string[], index: number): string {
  if (index < 0 || index >= arr.length) {
    return '';
  }
  return arr[index] || '';
}

/**
 * 简单 CSV 行解析，支持带引号的字段
 */
function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current);

  return result;
}

/**
 * 从 CSV 文件读取耗材申领数据
 * @param filePath CSV 文件路径
 * @returns 耗材申领记录数组
 */
export async function loadSupplyRecords(filePath: string): Promise<SupplyRequisition[]> {
  // 检查文件是否存在
  if (!fs.existsSync(filePath)) {
    throw new Error(`耗材数据文件不存在: ${filePath}`);
  }

  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split('\n').filter(line => line.trim() !== '');

  if (lines.length < 2) {
    throw new Error(`耗材数据文件为空或仅含表头: ${filePath}`);
  }

  // 解析表头
  const headerLine = lines[0] || '';
  const headers = headerLine.split(',').map(h => h.trim().replace(/^"|"$/g, ''));

  // 查找必需字段的索引
  const requiredFields = ['申领日期', '科室代码', '耗材编码'];
  const fieldIndices: Record<string, number> = {};

  for (const field of requiredFields) {
    const index = headers.indexOf(field);
    if (index === -1) {
      throw new Error(`耗材数据 CSV 缺少必需字段: ${field}`);
    }
    fieldIndices[field] = index;
  }

  // 可选字段索引
  const optionalFields = ['科室名称', '耗材名称', '规格', '单位', '关联手术日期'];
  for (const field of optionalFields) {
    fieldIndices[field] = headers.indexOf(field);
  }

  // 尝试匹配数量字段（可能有多种命名）
  fieldIndices['数量'] = headers.indexOf('数量');

  const records: SupplyRequisition[] = [];
  let skippedCount = 0;

  // 解析数据行
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line || line.trim() === '') continue;

    const values = parseCSVLine(line);

    const requisitionDateIdx = fieldIndices['申领日期']!;
    const deptCodeIdx = fieldIndices['科室代码']!;
    const supplyCodeIdx = fieldIndices['耗材编码']!;
    const quantityIdx = fieldIndices['数量']!;

    const requisitionDate = parseDate(safeGet(values, requisitionDateIdx));
    const deptCode = safeGet(values, deptCodeIdx).trim().replace(/^"|"$/g, '');
    const supplyCode = safeGet(values, supplyCodeIdx).trim().replace(/^"|"$/g, '');
    const quantity = parseQuantity(safeGet(values, quantityIdx));

    // 校验必需字段
    if (!requisitionDate || !deptCode || !supplyCode) {
      skippedCount++;
      continue;
    }

    const deptNameIdx = fieldIndices['科室名称'] ?? -1;
    const supplyNameIdx = fieldIndices['耗材名称'] ?? -1;
    const specIdx = fieldIndices['规格'] ?? -1;
    const unitIdx = fieldIndices['单位'] ?? -1;
    const linkedSurgeryDateIdx = fieldIndices['关联手术日期'] ?? -1;

    const linkedSurgeryDate = linkedSurgeryDateIdx >= 0
      ? parseDate(safeGet(values, linkedSurgeryDateIdx))
      : '';

    // 判断是否为非手术耗材（无关联手术日期）
    const isNonSurgerySupply = !linkedSurgeryDate || linkedSurgeryDate.trim() === '';

    const record: SupplyRequisition = {
      requisitionDate,
      deptCode,
      deptName: deptNameIdx >= 0 ? safeGet(values, deptNameIdx).trim().replace(/^"|"$/g, '') : '',
      supplyCode,
      supplyName: supplyNameIdx >= 0 ? safeGet(values, supplyNameIdx).trim().replace(/^"|"$/g, '') : '',
      spec: specIdx >= 0 ? safeGet(values, specIdx).trim().replace(/^"|"$/g, '') : '',
      unit: unitIdx >= 0 ? safeGet(values, unitIdx).trim().replace(/^"|"$/g, '') : '',
      quantity,
      linkedSurgeryDate: linkedSurgeryDate || undefined,
      isNonSurgerySupply,
    };

    records.push(record);
  }

  if (skippedCount > 0 && records.length === 0) {
    throw new Error(`耗材数据文件中所有记录都缺少必需字段，共跳过 ${skippedCount} 条`);
  }

  return records;
}
