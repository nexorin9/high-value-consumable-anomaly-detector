/**
 * PDF 报告生成器
 * 使用 pdfkit 生成高值耗材异常检测报告
 */

import PDFKit = require('pdfkit');
import * as fs from 'fs';
import * as path from 'path';
import { AnomalyRecord, AnomalySummary } from '../types';

const REPORT_TITLE = '高值耗材使用异常检测报告';
const PAGE_WIDTH = 595.28;  // A4 width in points
const PAGE_HEIGHT = 841.89; // A4 height in points
const MARGIN = 50;
const ROW_HEIGHT = 25;
const FONT_SIZE_NORMAL = 10;
const FONT_SIZE_SMALL = 8;

// 字体配置 - 尝试使用中文黑体，失败时回退到 Helvetica
let FONT_BOLD = 'Helvetica-Bold';
let FONT_REGULAR = 'Helvetica';

// 尝试注册中文字体
function registerFonts(doc: PDFKit.PDFDocument): void {
  const fontPaths = [
    'C:\\Windows\\Fonts\\simhei.ttf',    // Windows 黑体
    'C:\\Windows\\Fonts\\SimHei.ttf',    // Windows 黑体 (变体)
    '/usr/share/fonts/truetype/wqy/wqy-microhei.ttc',  // Linux
    '/System/Library/Fonts/PingFang.ttc',  // macOS
  ];

  let chineseFontRegistered = false;
  for (const fontPath of fontPaths) {
    try {
      if (fs.existsSync(fontPath)) {
        doc.registerFont('ChineseBold', fontPath);
        doc.registerFont('ChineseRegular', fontPath);
        FONT_BOLD = 'ChineseBold';
        FONT_REGULAR = 'ChineseRegular';
        chineseFontRegistered = true;
        break;
      }
    } catch (e) {
      // 字体注册失败，继续尝试下一个
    }
  }

  if (!chineseFontRegistered) {
    // 使用内置字体（中文无法显示，但英文可正常显示）
    FONT_BOLD = 'Helvetica-Bold';
    FONT_REGULAR = 'Helvetica';
  }
}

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
 * 风险等级中文映射和颜色
 */
function getRiskLevelText(level: string): string {
  switch (level) {
    case 'high': return '高危';
    case 'medium': return '中危';
    case 'low': return '低危';
    default: return level;
  }
}

function getRiskLevelColor(level: string): string {
  switch (level) {
    case 'high': return '#d32f2f';
    case 'medium': return '#f57c00';
    case 'low': return '#388e3c';
    default: return '#666666';
  }
}

/**
 * 生成 PDF 报告
 * @param anomalies 异常记录数组
 * @param summary 异常摘要
 * @param outputPath 输出文件路径
 */
export async function generatePDF(
  anomalies: AnomalyRecord[],
  summary: AnomalySummary,
  outputPath: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      // 确保输出目录存在
      const dir = path.dirname(outputPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      // 创建 PDF 文档
      const doc = new PDFKit({
        size: 'A4',
        margin: MARGIN,
        info: {
          Title: REPORT_TITLE,
          Author: '高值耗材异常检测系统',
          Subject: '耗材异常检测报告',
          CreationDate: new Date(),
        },
      });

      // 注册字体（支持中文回退到内置字体）
      registerFonts(doc);

      // 输出到文件
      const stream = fs.createWriteStream(outputPath);
      doc.pipe(stream);

      // 生成日期
      const generateDate = new Date().toLocaleDateString('zh-CN', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });

      // ===== 第1页：封面和摘要 =====
      addTitlePage(doc, generateDate, summary);

      // ===== 第2页起：异常明细表格 =====
      if (anomalies.length > 0) {
        addAnomalyTable(doc, anomalies, generateDate);
      }

      // ===== 最后一页：整改建议 =====
      addRecommendationPage(doc, summary, generateDate);

      // 结束文档
      doc.end();

      stream.on('finish', () => {
        console.log(`PDF 报告已生成: ${outputPath}`);
        resolve();
      });

      stream.on('error', (err) => {
        reject(err);
      });
    } catch (error) {
      reject(error);
    }
  });
}

/**
 * 添加封面页
 */
function addTitlePage(
  doc: PDFKit.PDFDocument,
  generateDate: string,
  summary: AnomalySummary
): void {
  const centerX = PAGE_WIDTH / 2;

  // 标题
  doc.fontSize(24)
    .font(FONT_BOLD)
    .fillColor('#1976d2')
    .text(REPORT_TITLE, 0, 150, { align: 'center' });

  // 分隔线
  doc.moveTo(MARGIN, 200)
    .lineTo(PAGE_WIDTH - MARGIN, 200)
    .stroke('#1976d2');

  // 生成日期
  doc.fontSize(12)
    .font(FONT_REGULAR)
    .fillColor('#666666')
    .text(`生成日期：${generateDate}`, 0, 220, { align: 'center' });

  // 统计摘要区域
  const summaryY = 280;

  // 摘要标题
  doc.fontSize(14)
    .font(FONT_BOLD)
    .fillColor('#333333')
    .text('异常检测统计摘要', MARGIN, summaryY);

  // 统计卡片
  const cardWidth = 150;
  const cardHeight = 80;
  const cardGap = 20;
  const cardsStartX = (PAGE_WIDTH - (cardWidth * 3 + cardGap * 2)) / 2;

  // 高危卡片
  drawStatCard(
    doc,
    cardsStartX,
    summaryY + 30,
    cardWidth,
    cardHeight,
    '高危异常',
    summary.high.toString(),
    '#d32f2f'
  );

  // 中危卡片
  drawStatCard(
    doc,
    cardsStartX + cardWidth + cardGap,
    summaryY + 30,
    cardWidth,
    cardHeight,
    '中危异常',
    summary.medium.toString(),
    '#f57c00'
  );

  // 低危卡片
  drawStatCard(
    doc,
    cardsStartX + (cardWidth + cardGap) * 2,
    summaryY + 30,
    cardWidth,
    cardHeight,
    '低危异常',
    summary.low.toString(),
    '#388e3c'
  );

  // 总异常数
  doc.fontSize(12)
    .font(FONT_REGULAR)
    .fillColor('#333333')
    .text(`异常记录总数：${summary.total} 条`, 0, summaryY + 140, { align: 'center' });

  // 按科室统计标题
  doc.fontSize(14)
    .font(FONT_BOLD)
    .fillColor('#333333')
    .text('按科室统计', MARGIN, summaryY + 180);

  // 科室统计表格
  const deptStats = Object.values(summary.byDept);
  if (deptStats.length > 0) {
    let deptY = summaryY + 210;
    doc.fontSize(FONT_SIZE_NORMAL)
      .font(FONT_REGULAR);

    // 表头
    doc.fillColor('#e3f2fd')
      .rect(MARGIN, deptY, PAGE_WIDTH - MARGIN * 2, 20)
      .fill();

    doc.fillColor('#1976d2')
      .text('科室名称', MARGIN + 5, deptY + 4)
      .text('总数', MARGIN + 150, deptY + 4)
      .text('高危', MARGIN + 200, deptY + 4)
      .text('中危', MARGIN + 250, deptY + 4)
      .text('低危', MARGIN + 300, deptY + 4);

    deptY += 20;

    // 数据行
    for (let i = 0; i < deptStats.length && i < 10; i++) {
      const dept = deptStats[i];
      if (!dept) continue;
      if (i % 2 === 0) {
        doc.fillColor('#f5f5f5')
          .rect(MARGIN, deptY, PAGE_WIDTH - MARGIN * 2, 18)
          .fill();
      }
      doc.fillColor('#333333')
        .text(dept.deptName, MARGIN + 5, deptY + 2, { width: 140 })
        .text(dept.total.toString(), MARGIN + 155, deptY + 2)
        .text(dept.high.toString(), MARGIN + 205, deptY + 2)
        .text(dept.medium.toString(), MARGIN + 255, deptY + 2)
        .text(dept.low.toString(), MARGIN + 305, deptY + 2);
      deptY += 18;
    }
  }

  // 按耗材统计标题
  const supplyTitleY = summaryY + 380;
  if (supplyTitleY < PAGE_HEIGHT - 100) {
    doc.fontSize(14)
      .font(FONT_BOLD)
      .fillColor('#333333')
      .text('按耗材统计', MARGIN, supplyTitleY);

    // 耗材统计表格
    const supplyStats = Object.values(summary.bySupply);
    if (supplyStats.length > 0) {
      let supplyY = supplyTitleY + 30;
      doc.fontSize(FONT_SIZE_NORMAL)
        .font(FONT_REGULAR);

      // 表头
      doc.fillColor('#e3f2fd')
        .rect(MARGIN, supplyY, PAGE_WIDTH - MARGIN * 2, 20)
        .fill();

      doc.fillColor('#1976d2')
        .text('耗材名称', MARGIN + 5, supplyY + 4)
        .text('总数', MARGIN + 200, supplyY + 4)
        .text('高危', MARGIN + 250, supplyY + 4)
        .text('中危', MARGIN + 300, supplyY + 4)
        .text('低危', MARGIN + 350, supplyY + 4);

      supplyY += 20;

      // 数据行
      for (let i = 0; i < supplyStats.length && i < 8; i++) {
        const supply = supplyStats[i];
        if (!supply) continue;
        if (i % 2 === 0) {
          doc.fillColor('#f5f5f5')
            .rect(MARGIN, supplyY, PAGE_WIDTH - MARGIN * 2, 18)
            .fill();
        }
        doc.fillColor('#333333')
          .text(supply.supplyName, MARGIN + 5, supplyY + 2, { width: 190 })
          .text(supply.total.toString(), MARGIN + 205, supplyY + 2)
          .text(supply.high.toString(), MARGIN + 255, supplyY + 2)
          .text(supply.medium.toString(), MARGIN + 305, supplyY + 2)
          .text(supply.low.toString(), MARGIN + 355, supplyY + 2);
        supplyY += 18;
      }
    }
  }
}

/**
 * 绘制统计卡片
 */
function drawStatCard(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  width: number,
  height: number,
  title: string,
  value: string,
  color: string
): void {
  // 卡片背景
  doc.fillColor('#ffffff')
    .rect(x, y, width, height)
    .stroke(color);

  // 顶部色条
  doc.fillColor(color)
    .rect(x, y, width, 5)
    .fill();

  // 标题
  doc.fontSize(12)
    .font(FONT_REGULAR)
    .fillColor('#666666')
    .text(title, x, y + 15, { width, align: 'center' });

  // 数值
  doc.fontSize(28)
    .font(FONT_BOLD)
    .fillColor(color)
    .text(value, x, y + 35, { width, align: 'center' });
}

/**
 * 添加页眉
 */
function addPageHeader(doc: PDFKit.PDFDocument, generateDate: string): void {
  const headerY = 30;

  // 报告标题
  doc.fontSize(10)
    .font(FONT_REGULAR)
    .fillColor('#666666')
    .text(REPORT_TITLE, MARGIN, headerY);

  // 生成日期
  doc.fontSize(10)
    .font(FONT_REGULAR)
    .fillColor('#666666')
    .text(generateDate, PAGE_WIDTH - MARGIN - 100, headerY);

  // 分隔线
  doc.moveTo(MARGIN, headerY + 15)
    .lineTo(PAGE_WIDTH - MARGIN, headerY + 15)
    .stroke('#cccccc');
}

/**
 * 添加异常明细表格（分页）
 */
function addAnomalyTable(
  doc: PDFKit.PDFDocument,
  anomalies: AnomalyRecord[],
  generateDate: string
): void {
  const colWidths = {
    seq: 30,
    dept: 60,
    supply: 70,
    method: 55,
    actual: 50,
    baseline: 50,
    deviation: 45,
    risk: 35,
  };

  const tableWidth = Object.values(colWidths).reduce((a, b) => a + b, 0);
  const startX = (PAGE_WIDTH - tableWidth) / 2;

  let currentY = MARGIN;
  let pageNum = 1;
  const maxRowsPerPage = 22; // 调整每页行数，留出页眉和页脚空间
  let rowCount = 0;

  // 记录总页数（后面需要重新计算，这里先估算）
  const totalPages = Math.max(1, Math.ceil(anomalies.length / maxRowsPerPage));

  // 新起一页用于异常明细
  doc.addPage();

  // 添加页眉
  addPageHeader(doc, generateDate);

  // 表头
  function drawTableHeader(y: number): void {
    doc.fontSize(FONT_SIZE_SMALL)
      .font(FONT_BOLD);

    // 表头背景
    doc.fillColor('#1976d2')
      .rect(startX, y, tableWidth, ROW_HEIGHT)
      .fill();

    doc.fillColor('#ffffff');
    let x = startX + 3;
    x = printCell(doc, '序号', x, y + 6, colWidths.seq, FONT_SIZE_SMALL);
    x = printCell(doc, '科室', x, y + 6, colWidths.dept, FONT_SIZE_SMALL);
    x = printCell(doc, '耗材名称', x, y + 6, colWidths.supply, FONT_SIZE_SMALL);
    x = printCell(doc, '检测方法', x, y + 6, colWidths.method, FONT_SIZE_SMALL);
    x = printCell(doc, '实测值', x, y + 6, colWidths.actual, FONT_SIZE_SMALL);
    x = printCell(doc, '基线值', x, y + 6, colWidths.baseline, FONT_SIZE_SMALL);
    x = printCell(doc, '偏离度', x, y + 6, colWidths.deviation, FONT_SIZE_SMALL);
    x = printCell(doc, '风险', x, y + 6, colWidths.risk, FONT_SIZE_SMALL);
  }

  // 绘制表头
  currentY = 55; // 留出页眉空间
  drawTableHeader(currentY);
  currentY += ROW_HEIGHT;
  rowCount++;

  // 遍历异常记录
  for (let i = 0; i < anomalies.length; i++) {
    const anomaly = anomalies[i];
    if (!anomaly) continue;

    // 检查是否需要分页
    if (rowCount >= maxRowsPerPage) {
      // 添加页脚（带总页数）
      addPageFooter(doc, pageNum, totalPages);

      // 新增一页
      doc.addPage();
      pageNum++;

      // 添加页眉
      addPageHeader(doc, generateDate);

      // 绘制新页表头
      currentY = 55;
      drawTableHeader(currentY);
      currentY += ROW_HEIGHT;
      rowCount = 1;
    }

    // 交替背景色
    if (rowCount % 2 === 0) {
      doc.fillColor('#f5f5f5')
        .rect(startX, currentY, tableWidth, ROW_HEIGHT)
        .fill();
    }

    // 绘制行
    doc.fontSize(FONT_SIZE_SMALL)
      .font(FONT_REGULAR);

    const riskColor = getRiskLevelColor(anomaly.riskLevel);
    let x = startX + 3;

    x = printCell(doc, (i + 1).toString(), x, currentY + 6, colWidths.seq, FONT_SIZE_SMALL);
    x = printCell(doc, anomaly.deptName, x, currentY + 6, colWidths.dept, FONT_SIZE_SMALL);
    x = printCell(doc, anomaly.supplyName, x, currentY + 6, colWidths.supply, FONT_SIZE_SMALL);
    x = printCell(doc, getDetectionMethodText(anomaly.detectionMethod), x, currentY + 6, colWidths.method, FONT_SIZE_SMALL);
    x = printCell(doc, anomaly.actualValue.toFixed(2), x, currentY + 6, colWidths.actual, FONT_SIZE_SMALL);
    x = printCell(doc, anomaly.baselineValue.toFixed(2), x, currentY + 6, colWidths.baseline, FONT_SIZE_SMALL);

    // 偏离度显示
    const deviationText = `${anomaly.deviation > 0 ? '+' : ''}${(anomaly.deviation * 100).toFixed(1)}%`;
    doc.fillColor('#333333')
      .text(deviationText, x + 2, currentY + 6, { width: colWidths.deviation - 4 });
    x += colWidths.deviation;

    // 风险等级
    doc.fillColor(riskColor)
      .text(getRiskLevelText(anomaly.riskLevel), x + 2, currentY + 6, { width: colWidths.risk - 4 });

    currentY += ROW_HEIGHT;
    rowCount++;
  }

  // 添加最后一页的页脚（带总页数）
  addPageFooter(doc, pageNum, totalPages);
}

/**
 * 添加页脚
 */
function addPageFooter(doc: PDFKit.PDFDocument, pageNum: number, totalPages: number = 1): void {
  doc.fontSize(FONT_SIZE_SMALL)
    .font(FONT_REGULAR)
    .fillColor('#999999')
    .text(
      `${pageNum} / ${totalPages}`,
      0,
      PAGE_HEIGHT - MARGIN,
      { align: 'center', width: PAGE_WIDTH }
    );
}

/**
 * 打印单元格内容
 */
function printCell(
  doc: PDFKit.PDFDocument,
  text: string,
  x: number,
  y: number,
  width: number,
  fontSize: number
): number {
  doc.fontSize(fontSize);
  doc.fillColor('#ffffff')
    .text(text, x, y, { width: width - 4 });
  return x + width;
}

/**
 * 添加整改建议页
 */
function addRecommendationPage(
  doc: PDFKit.PDFDocument,
  summary: AnomalySummary,
  generateDate: string
): void {
  doc.addPage();

  // 添加页眉
  addPageHeader(doc, generateDate);

  const titleY = 55; // 留出页眉空间

  // 标题
  doc.fontSize(18)
    .font(FONT_BOLD)
    .fillColor('#1976d2')
    .text('整改建议', MARGIN, titleY);

  // 分隔线
  doc.moveTo(MARGIN, titleY + 30)
    .lineTo(PAGE_WIDTH - MARGIN, titleY + 30)
    .stroke('#1976d2');

  let currentY = titleY + 50;

  // 高危异常处理建议
  if (summary.high > 0) {
    doc.fontSize(14)
      .font(FONT_BOLD)
      .fillColor('#d32f2f')
      .text(`【高危异常】(共 ${summary.high} 项)`, MARGIN, currentY);
    currentY += 30;

    doc.fontSize(FONT_SIZE_NORMAL)
      .font(FONT_REGULAR)
      .fillColor('#333333');

    const highRecommendations = [
      '1. 立即展开专项调查，核实耗材实际使用情况',
      '2. 检查耗材申领流程，排查是否存在虚报或冒领',
      '3. 核对手术记录与耗材消耗是否匹配',
      '4. 如发现违规行为，按规定上报纪检监察部门',
      '5. 加强该科室/手术类型的耗材使用监控',
    ];

    for (const rec of highRecommendations) {
      doc.text(rec, MARGIN + 10, currentY, { width: PAGE_WIDTH - MARGIN * 2 - 20 });
      currentY += 20;
    }
    currentY += 15;
  }

  // 中危异常处理建议
  if (summary.medium > 0) {
    doc.fontSize(14)
      .font(FONT_BOLD)
      .fillColor('#f57c00')
      .text(`【中危异常】(共 ${summary.medium} 项)`, MARGIN, currentY);
    currentY += 30;

    doc.fontSize(FONT_SIZE_NORMAL)
      .font(FONT_REGULAR)
      .fillColor('#333333');

    const mediumRecommendations = [
      '1. 联系相关科室负责人，了解异常原因',
      '2. 核对耗材使用登记与实际库存是否一致',
      '3. 分析近期手术量变化是否影响耗材消耗',
      '4. 检查是否存在规格变更或新手术类型引入',
      '5. 在 15 个工作日内提交书面说明',
    ];

    for (const rec of mediumRecommendations) {
      doc.text(rec, MARGIN + 10, currentY, { width: PAGE_WIDTH - MARGIN * 2 - 20 });
      currentY += 20;
    }
    currentY += 15;
  }

  // 低危异常处理建议
  if (summary.low > 0) {
    doc.fontSize(14)
      .font(FONT_BOLD)
      .fillColor('#388e3c')
      .text(`【低危异常】(共 ${summary.low} 项)`, MARGIN, currentY);
    currentY += 30;

    doc.fontSize(FONT_SIZE_NORMAL)
      .font(FONT_REGULAR)
      .fillColor('#333333');

    const lowRecommendations = [
      '1. 纳入日常监控范围，持续关注变化趋势',
      '2. 核对数据采集和计算口径是否正确',
      '3. 在季度质控会议上进行回顾分析',
      '4. 如持续异常，及时调整基线参数',
    ];

    for (const rec of lowRecommendations) {
      doc.text(rec, MARGIN + 10, currentY, { width: PAGE_WIDTH - MARGIN * 2 - 20 });
      currentY += 20;
    }
    currentY += 15;
  }

  // 通用建议
  if (summary.total === 0) {
    doc.fontSize(14)
      .font(FONT_BOLD)
      .fillColor('#388e3c')
      .text('【无异常】', MARGIN, currentY);
    currentY += 30;

    doc.fontSize(FONT_SIZE_NORMAL)
      .font(FONT_REGULAR)
      .fillColor('#333333')
      .text('恭喜！本次检测未发现明显异常，建议继续保持当前耗材管理模式。', MARGIN, currentY);
    currentY += 30;
  }

  // 通用建议
  currentY += 20;
  doc.fontSize(14)
    .font(FONT_BOLD)
    .fillColor('#333333')
    .text('【通用管理建议】', MARGIN, currentY);
  currentY += 30;

  doc.fontSize(FONT_SIZE_NORMAL)
    .font(FONT_REGULAR)
    .fillColor('#333333');

  const generalRecommendations = [
    '1. 建立健全耗材使用登记制度，确保数据真实准确',
    '2. 定期（每月/每季度）对耗材使用数据进行回顾分析',
    '3. 加强手术室与库房的沟通协调，及时更新耗材规格信息',
    '4. 对新引入的手术类型或耗材，及时更新映射表和基线',
    '5. 定期培训相关人员，提高规范使用意识',
    '6. 建议逐步推进耗材使用的全程追溯管理',
  ];

  for (const rec of generalRecommendations) {
    doc.text(rec, MARGIN + 10, currentY, { width: PAGE_WIDTH - MARGIN * 2 - 20 });
    currentY += 20;
  }

  // 报告说明
  currentY += 30;
  doc.fontSize(FONT_SIZE_SMALL)
    .font(FONT_REGULAR)
    .fillColor('#999999')
    .text('注：本报告由高值耗材使用异常检测系统自动生成，仅供参考。具体处理意见请结合实际情况制定。', MARGIN, currentY, { width: PAGE_WIDTH - MARGIN * 2 });
}