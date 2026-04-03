/**
 * 高值耗材使用异常检测台账 - 环境配置模块
 * 从 .env 文件加载环境变量配置
 */

import * as path from 'path';
import * as fs from 'fs';

/**
 * 环境配置接口
 */
export interface EnvConfig {
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  defaultOutputDir: string;
  defaultFormat: 'pdf' | 'html' | 'excel' | 'both';
  longitudinalThresholdMultiplier: number;
  horizontalThresholdMultiplier: number;
  verboseLogging: boolean;
  surgeryDelay: number;
  supplyDelay: number;
  reportOrgName: string;
  pdfPageSize: 'A4' | 'Letter';
  excelAnomalySheetName: string;
  excelDeptSheetName: string;
  deptComparisonMinSamples: number;
  degradedThresholdMultiplier: number;
  baselineMinSamples: number;
}

/**
 * 默认配置值
 */
const defaultConfig: EnvConfig = {
  logLevel: 'info',
  defaultOutputDir: './reports',
  defaultFormat: 'both',
  longitudinalThresholdMultiplier: 2,
  horizontalThresholdMultiplier: 2,
  verboseLogging: false,
  surgeryDelay: 0,
  supplyDelay: 0,
  reportOrgName: '医院耗材管理部门',
  pdfPageSize: 'A4',
  excelAnomalySheetName: '异常明细',
  excelDeptSheetName: '科室统计',
  deptComparisonMinSamples: 5,
  degradedThresholdMultiplier: 2.5,
  baselineMinSamples: 2,
};

/**
 * 加载 .env 文件并返回配置
 */
function loadEnvConfig(): EnvConfig {
  const config = { ...defaultConfig };

  // 尝试加载 .env 文件
  const envPaths = [
    path.join(process.cwd(), '.env'),
    path.join(__dirname, '..', '.env'),
    path.join(__dirname, '..', '..', '.env'),
  ];

  for (const envPath of envPaths) {
    if (fs.existsSync(envPath)) {
      try {
        const envContent = fs.readFileSync(envPath, 'utf-8');
        const envVars = parseEnvContent(envContent);

        // 应用环境变量到配置
        if (envVars.LOG_LEVEL) {
          const logLevels: ['debug', 'info', 'warn', 'error'] = ['debug', 'info', 'warn', 'error'];
          if (logLevels.includes(envVars.LOG_LEVEL as any)) {
            config.logLevel = envVars.LOG_LEVEL as any;
          }
        }
        if (envVars.DEFAULT_OUTPUT_DIR) {
          config.defaultOutputDir = envVars.DEFAULT_OUTPUT_DIR;
        }
        if (envVars.DEFAULT_FORMAT) {
          const formats: ['pdf', 'html', 'excel', 'both'] = ['pdf', 'html', 'excel', 'both'];
          if (formats.includes(envVars.DEFAULT_FORMAT as any)) {
            config.defaultFormat = envVars.DEFAULT_FORMAT as any;
          }
        }
        if (envVars.LONGITUDINAL_THRESHOLD_MULTIPLIER) {
          const val = parseFloat(envVars.LONGITUDINAL_THRESHOLD_MULTIPLIER);
          if (!isNaN(val) && val > 0) {
            config.longitudinalThresholdMultiplier = val;
          }
        }
        if (envVars.HORIZONTAL_THRESHOLD_MULTIPLIER) {
          const val = parseFloat(envVars.HORIZONTAL_THRESHOLD_MULTIPLIER);
          if (!isNaN(val) && val > 0) {
            config.horizontalThresholdMultiplier = val;
          }
        }
        if (envVars.VERBOSE_LOGGING) {
          config.verboseLogging = envVars.VERBOSE_LOGGING === 'true';
        }
        if (envVars.SURGERY_DELAY) {
          const val = parseInt(envVars.SURGERY_DELAY, 10);
          if (!isNaN(val) && val >= 0) {
            config.surgeryDelay = val;
          }
        }
        if (envVars.SUPPLY_DELAY) {
          const val = parseInt(envVars.SUPPLY_DELAY, 10);
          if (!isNaN(val) && val >= 0) {
            config.supplyDelay = val;
          }
        }
        if (envVars.REPORT_ORG_NAME) {
          config.reportOrgName = envVars.REPORT_ORG_NAME;
        }
        if (envVars.PDF_PAGE_SIZE) {
          const sizes: ['A4', 'Letter'] = ['A4', 'Letter'];
          if (sizes.includes(envVars.PDF_PAGE_SIZE as any)) {
            config.pdfPageSize = envVars.PDF_PAGE_SIZE as any;
          }
        }
        if (envVars.EXCEL_ANOMALY_SHEET_NAME) {
          config.excelAnomalySheetName = envVars.EXCEL_ANOMALY_SHEET_NAME;
        }
        if (envVars.EXCEL_DEPT_SHEET_NAME) {
          config.excelDeptSheetName = envVars.EXCEL_DEPT_SHEET_NAME;
        }
        if (envVars.DEPT_COMPARISON_MIN_SAMPLES) {
          const val = parseInt(envVars.DEPT_COMPARISON_MIN_SAMPLES, 10);
          if (!isNaN(val) && val > 0) {
            config.deptComparisonMinSamples = val;
          }
        }
        if (envVars.DEGRADED_THRESHOLD_MULTIPLIER) {
          const val = parseFloat(envVars.DEGRADED_THRESHOLD_MULTIPLIER);
          if (!isNaN(val) && val > 0) {
            config.degradedThresholdMultiplier = val;
          }
        }
        if (envVars.BASELINE_MIN_SAMPLES) {
          const val = parseInt(envVars.BASELINE_MIN_SAMPLES, 10);
          if (!isNaN(val) && val > 0) {
            config.baselineMinSamples = val;
          }
        }
      } catch (error) {
        // 忽略 .env 解析错误，使用默认配置
      }
      break;
    }
  }

  return config;
}

/**
 * 解析 .env 文件内容
 */
function parseEnvContent(content: string): Record<string, string> {
  const result: Record<string, string> = {};
  const lines = content.split('\n');

  for (const line of lines) {
    const trimmed = line.trim();
    // 跳过空行和注释
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    // 解析 KEY=VALUE 格式
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex > 0) {
      const key = trimmed.substring(0, eqIndex).trim();
      let value = trimmed.substring(eqIndex + 1).trim();
      // 去除引号
      if ((value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      result[key] = value;
    }
  }

  return result;
}

/**
 * 获取全局配置单例
 */
let globalConfig: EnvConfig | null = null;

export function getConfig(): EnvConfig {
  if (!globalConfig) {
    globalConfig = loadEnvConfig();
  }
  return globalConfig;
}

/**
 * 重置配置（用于测试）
 */
export function resetConfig(): void {
  globalConfig = null;
}
