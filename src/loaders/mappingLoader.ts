/**
 * 耗材-手术映射表 CSV 读取模块
 */

import * as fs from 'fs';
import { SupplySurgeryMapping } from '../types';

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
 * 解析推荐用量范围字符串，支持「10-20」或「10~20」格式
 * @param rangeStr 范围字符串，如 "10-20" 或 "10~20"
 * @returns [min, max] 数组
 */
function parseRange(rangeStr: string): [number, number] {
  const trimmed = rangeStr.trim();
  if (!trimmed) {
    return [0, 0];
  }

  // 尝试用横杠或波浪号分割
  const separator = trimmed.includes('-') ? '-' : trimmed.includes('~') ? '~' : null;

  if (separator) {
    const parts = trimmed.split(separator);
    if (parts.length === 2) {
      const firstPart = parts[0];
      const secondPart = parts[1];
      if (firstPart !== undefined && secondPart !== undefined) {
        const min = parseFloat(firstPart.trim());
        const max = parseFloat(secondPart.trim());
        if (!isNaN(min) && !isNaN(max)) {
          return [min, max];
        }
      }
    }
  }

  // 如果无法解析为范围，尝试当作单个数字处理
  const single = parseFloat(trimmed);
  if (!isNaN(single)) {
    return [single, single];
  }

  return [0, 0];
}

/**
 * 从 CSV 文件读取耗材-手术映射表
 * @param filePath CSV 文件路径
 * @returns 耗材-手术映射记录数组
 */
export async function loadMapping(filePath: string): Promise<SupplySurgeryMapping[]> {
  // 检查文件是否存在
  if (!fs.existsSync(filePath)) {
    throw new Error(`映射表文件不存在: ${filePath}`);
  }

  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split('\n').filter(line => line.trim() !== '');

  if (lines.length < 2) {
    throw new Error(`映射表文件为空或仅含表头: ${filePath}`);
  }

  // 解析表头
  const headerLine = lines[0] || '';
  const headers = headerLine.split(',').map(h => h.trim().replace(/^"|"$/g, ''));

  // 查找必需字段的索引
  const requiredFields = ['手术类型编码', '耗材编码'];
  const fieldIndices: Record<string, number> = {};

  for (const field of requiredFields) {
    const index = headers.indexOf(field);
    if (index === -1) {
      throw new Error(`映射表 CSV 缺少必需字段: ${field}`);
    }
    fieldIndices[field] = index;
  }

  // 可选字段索引
  const optionalFields = ['耗材名称', '规格', '推荐用量最小', '推荐用量最大'];
  for (const field of optionalFields) {
    fieldIndices[field] = headers.indexOf(field);
  }

  // 尝试兼容旧格式：推荐用量范围（单个字段）
  fieldIndices['推荐用量范围'] = headers.indexOf('推荐用量范围');

  const records: SupplySurgeryMapping[] = [];
  let skippedCount = 0;

  // 解析数据行
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line || line.trim() === '') continue;

    const values = parseCSVLine(line);

    const surgeryTypeCodeIdx = fieldIndices['手术类型编码']!;
    const supplyCodeIdx = fieldIndices['耗材编码']!;

    const surgeryTypeCode = safeGet(values, surgeryTypeCodeIdx).trim().replace(/^"|"$/g, '');
    const supplyCode = safeGet(values, supplyCodeIdx).trim().replace(/^"|"$/g, '');

    // 校验必需字段
    if (!surgeryTypeCode || !supplyCode) {
      skippedCount++;
      continue;
    }

    const supplyNameIdx = fieldIndices['耗材名称'] ?? -1;
    const specIdx = fieldIndices['规格'] ?? -1;
    const recommendedMinIdx = fieldIndices['推荐用量最小'] ?? -1;
    const recommendedMaxIdx = fieldIndices['推荐用量最大'] ?? -1;
    const rangeIdx = fieldIndices['推荐用量范围'] ?? -1;

    // 解析推荐用量
    let recommendedMin = 0;
    let recommendedMax = 0;

    if (recommendedMinIdx >= 0 && recommendedMaxIdx >= 0) {
      // 新格式：分离的最小/最大字段
      const minStr = safeGet(values, recommendedMinIdx).trim();
      const maxStr = safeGet(values, recommendedMaxIdx).trim();
      recommendedMin = parseFloat(minStr) || 0;
      recommendedMax = parseFloat(maxStr) || 0;
    } else if (rangeIdx >= 0) {
      // 旧格式：单个范围字段 "10-20"
      const rangeStr = safeGet(values, rangeIdx).trim();
      const [min, max] = parseRange(rangeStr);
      recommendedMin = min;
      recommendedMax = max;
    }

    const record: SupplySurgeryMapping = {
      surgeryTypeCode,
      supplyCode,
      supplyName: supplyNameIdx >= 0 ? safeGet(values, supplyNameIdx).trim().replace(/^"|"$/g, '') : '',
      spec: specIdx >= 0 ? safeGet(values, specIdx).trim().replace(/^"|"$/g, '') : '',
      recommendedMin,
      recommendedMax,
    };

    records.push(record);
  }

  if (skippedCount > 0 && records.length === 0) {
    throw new Error(`映射表文件中所有记录都缺少必需字段，共跳过 ${skippedCount} 条`);
  }

  return records;
}