/**
 * 手术排台数据 CSV 读取模块
 */

import * as fs from 'fs';
import { SurgeryRecord } from '../types';

/**
 * 解析日期字符串，支持 YYYY-MM-DD 和 YYYY/MM/DD 格式
 */
function parseDate(dateStr: string | undefined): string {
  if (!dateStr || dateStr.trim() === '') {
    return '';
  }
  const trimmed = dateStr.trim();
  // 替换斜杠为横杠，统一为 YYYY-MM-DD 格式
  return trimmed.replace(/\//g, '-');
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
 * 从 CSV 文件读取手术排台数据
 * @param filePath CSV 文件路径
 * @returns 手术记录数组
 */
export async function loadSurgeryRecords(filePath: string): Promise<SurgeryRecord[]> {
  // 检查文件是否存在
  if (!fs.existsSync(filePath)) {
    throw new Error(`手术数据文件不存在: ${filePath}`);
  }

  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split('\n').filter(line => line.trim() !== '');

  if (lines.length < 2) {
    throw new Error(`手术数据文件为空或仅含表头: ${filePath}`);
  }

  // 解析表头
  const headerLine = lines[0] || '';
  const headers = headerLine.split(',').map(h => h.trim().replace(/^"|"$/g, ''));

  // 查找必需字段的索引
  const requiredFields = ['手术日期', '手术类型编码', '科室代码'];
  const fieldIndices: Record<string, number> = {};

  for (const field of requiredFields) {
    const index = headers.indexOf(field);
    if (index === -1) {
      throw new Error(`手术数据 CSV 缺少必需字段: ${field}`);
    }
    fieldIndices[field] = index;
  }

  // 可选字段索引（找不到时为 -1）
  const optionalFields = ['手术类型名称', '主刀医生', '手术间'];
  for (const field of optionalFields) {
    fieldIndices[field] = headers.indexOf(field);
  }

  // 科室名称字段索引（未在 requiredFields 中，但 record 需要）
  fieldIndices['科室名称'] = headers.indexOf('科室名称');

  const records: SurgeryRecord[] = [];
  let skippedCount = 0;

  // 解析数据行
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line || line.trim() === '') continue;

    // 简单 CSV 解析（处理带引号的字段）
    const values = parseCSVLine(line);

    const surgeryDateIdx = fieldIndices['手术日期']!;
    const surgeryTypeCodeIdx = fieldIndices['手术类型编码']!;
    const deptCodeIdx = fieldIndices['科室代码']!;

    const surgeryDate = parseDate(safeGet(values, surgeryDateIdx));
    const surgeryTypeCode = safeGet(values, surgeryTypeCodeIdx).trim().replace(/^"|"$/g, '');
    const deptCode = safeGet(values, deptCodeIdx).trim().replace(/^"|"$/g, '');

    // 校验必需字段
    if (!surgeryDate || !surgeryTypeCode || !deptCode) {
      skippedCount++;
      continue;
    }

    const deptNameIdx = fieldIndices['科室名称'] ?? -1;
    const surgeryTypeNameIdx = fieldIndices['手术类型名称'] ?? -1;
    const surgeonIdx = fieldIndices['主刀医生'] ?? -1;
    const operatingRoomIdx = fieldIndices['手术间'] ?? -1;

    const record: SurgeryRecord = {
      surgeryDate,
      surgeryTypeCode,
      deptCode,
      deptName: deptNameIdx >= 0 ? safeGet(values, deptNameIdx).trim().replace(/^"|"$/g, '') : '',
      surgeryTypeName: surgeryTypeNameIdx >= 0 ? safeGet(values, surgeryTypeNameIdx).trim().replace(/^"|"$/g, '') : '',
      surgeon: surgeonIdx >= 0 ? safeGet(values, surgeonIdx).trim().replace(/^"|"$/g, '') : '',
      operatingRoom: operatingRoomIdx >= 0 ? safeGet(values, operatingRoomIdx).trim().replace(/^"|"$/g, '') : '',
    };

    records.push(record);
  }

  if (skippedCount > 0 && records.length === 0) {
    throw new Error(`手术数据文件中所有记录都缺少必需字段，共跳过 ${skippedCount} 条`);
  }

  return records;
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