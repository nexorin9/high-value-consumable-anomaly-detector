/**
 * 高值耗材使用异常检测台账 - CLI 入口
 */
import { Command } from 'commander';
import * as fs from 'fs';
import * as path from 'path';
import { CLIOptions } from './types';

/**
 * 验证文件是否存在
 */
function validateFile(filePath: string, fileType: string): void {
  if (!fs.existsSync(filePath)) {
    console.error(`错误: ${fileType} 文件不存在: ${filePath}`);
    process.exit(1);
  }
  const stat = fs.statSync(filePath);
  if (!stat.isFile()) {
    console.error(`错误: ${fileType} 路径不是文件: ${filePath}`);
    process.exit(1);
  }
}

/**
 * 验证输出目录
 */
function validateOutputDir(dirPath: string): void {
  if (fs.existsSync(dirPath)) {
    const stat = fs.statSync(dirPath);
    if (!stat.isDirectory()) {
      console.error(`错误: 输出路径不是目录: ${dirPath}`);
      process.exit(1);
    }
  }
}

/**
 * 创建 CLI 程序
 */
export function createCLI(): Command {
  const program = new Command();

  program
    .name('high-value-consumable-anomaly-detector')
    .description('高值耗材使用异常检测台账 — 对接耗材申领记录与手术排台数据，建立「手术类型-耗材种类-用量」基线，检测异常偏离，生成科室级耗材异常报告。')
    .version('1.0.0');

  program
    .requiredOption('-s, --surgery <path>', '手术排台数据 CSV 文件路径')
    .requiredOption('-u, --supply <path>', '耗材申领数据 CSV 文件路径')
    .requiredOption('-m, --mapping <path>', '耗材-手术映射表 CSV 文件路径')
    .requiredOption('-o, --output <dir>', '输出目录路径')
    .requiredOption('-f, --format <format>', '报告格式: pdf | html | excel | both', 'both')
    .option('-v, --verbose', '详细输出模式', false)
    .option('--skip-mapping', '当映射表缺失时跳过规格校验', false)
    .option('--surgery-delay <seconds>', '手术数据加载模拟延迟（秒）', '0')
    .option('--supply-delay <seconds>', '耗材数据加载模拟延迟（秒）', '0');

  return program;
}

/**
 * 解析命令行参数并验证
 */
export function parseAndValidate(argv: string[]): CLIOptions {
  const program = createCLI();

  // commander v14+ requires full argv (including node path and script path)
  // Pass directly without slicing - commander handles the parsing internally
  program.parse(argv);

  const options = program.opts();

  // 验证必填文件
  validateFile(options.surgery, '手术排台数据');
  validateFile(options.supply, '耗材申领数据');
  validateFile(options.mapping, '映射表');

  // 验证输出目录
  validateOutputDir(options.output);

  // 验证格式
  const validFormats = ['pdf', 'html', 'excel', 'both'];
  if (!validFormats.includes(options.format)) {
    console.error(`错误: 无效的报告格式 "${options.format}"，必须是: ${validFormats.join(', ')}`);
    process.exit(1);
  }

  const cliOptions: CLIOptions = {
    surgery: path.resolve(options.surgery),
    supply: path.resolve(options.supply),
    mapping: path.resolve(options.mapping),
    output: path.resolve(options.output),
    format: options.format as 'pdf' | 'html' | 'excel' | 'both',
    verbose: options.verbose || false,
    skipMapping: options.skipMapping || false,
  };

  return cliOptions;
}

/**
 * 打印帮助信息
 */
export function printHelp(): void {
  const program = createCLI();
  console.log(program.helpInformation());
}
