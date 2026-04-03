/**
 * HTML 台账生成器
 * 将 JSON 数据嵌入 HTML，生成可直接双击打开的独立台账页面
 */

import * as fs from 'fs';
import * as path from 'path';
import { AnomalyRecord, AnomalySummary } from '../types';

/**
 * 读取 JSON 文件内容
 */
function readJsonFile<T>(filePath: string): T {
  const content = fs.readFileSync(filePath, 'utf-8');
  return JSON.parse(content) as T;
}

/**
 * 将数据转换为 JavaScript 对象字面量字符串
 * 用于嵌入到 HTML 中
 */
function toJsLiteral(obj: unknown): string {
  return JSON.stringify(obj, null, 2)
    .replace(/\\/g, '\\\\')
    .replace(/`/g, '\\`')
    .replace(/\$/g, '\\$');
}

/**
 * 生成内嵌完整 ECharts 的 HTML 台账
 * 直接双击即可在浏览器中打开，无需 Web 服务器
 */
function generateHtmlContent(
  generatedAt: string,
  summary: AnomalySummary,
  anomalies: AnomalyRecord[]
): string {
  const reportDataLiteral = toJsLiteral({
    generatedAt,
    summary,
    anomalies
  });

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>高值耗材异常检测台账</title>
  <script src="https://cdn.jsdelivr.net/npm/echarts@5.4.3/dist/echarts.min.js"></script>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Microsoft YaHei', sans-serif; background: #f5f7fa; color: #333; padding: 20px; }
    .container { max-width: 1400px; margin: 0 auto; }
    .header { background: linear-gradient(135deg, #1a73e8, #0d47a1); color: white; padding: 24px 32px; border-radius: 12px; margin-bottom: 24px; box-shadow: 0 4px 12px rgba(26, 115, 232, 0.3); }
    .header h1 { font-size: 24px; font-weight: 600; margin-bottom: 8px; }
    .header .subtitle { font-size: 14px; opacity: 0.9; }
    .stats-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px; margin-bottom: 24px; }
    .stat-card { background: white; border-radius: 12px; padding: 20px 24px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08); transition: transform 0.2s, box-shadow 0.2s; }
    .stat-card:hover { transform: translateY(-2px); box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12); }
    .stat-card.high { border-left: 4px solid #dc3545; background: linear-gradient(135deg, #fff5f5, #ffffff); }
    .stat-card.medium { border-left: 4px solid #ffc107; background: linear-gradient(135deg, #fffdf0, #ffffff); }
    .stat-card.low { border-left: 4px solid #28a745; background: linear-gradient(135deg, #f0fff4, #ffffff); }
    .stat-card.total { border-left: 4px solid #1a73e8; background: linear-gradient(135deg, #e8f0fe, #ffffff); }
    .stat-card .label { font-size: 13px; color: #666; margin-bottom: 8px; }
    .stat-card .value { font-size: 32px; font-weight: 700; }
    .stat-card.high .value { color: #dc3545; }
    .stat-card.medium .value { color: #ffc107; }
    .stat-card.low .value { color: #28a745; }
    .stat-card.total .value { color: #1a73e8; }
    .stat-card .desc { font-size: 12px; color: #999; margin-top: 4px; }
    .charts-section { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 16px; margin-bottom: 24px; }
    @media (max-width: 1200px) { .charts-section { grid-template-columns: 1fr 1fr; } }
    @media (max-width: 768px) { .charts-section { grid-template-columns: 1fr; } }
    .chart-card { background: white; border-radius: 12px; padding: 20px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08); }
    .chart-card h3 { font-size: 15px; color: #333; margin-bottom: 16px; padding-bottom: 12px; border-bottom: 1px solid #eee; }
    .chart-container { height: 300px; }
    .table-section { background: white; border-radius: 12px; padding: 20px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08); margin-bottom: 24px; }
    .table-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; flex-wrap: wrap; gap: 12px; }
    .table-header h3 { font-size: 15px; color: #333; }
    .filters { display: flex; gap: 12px; flex-wrap: wrap; }
    .filter-group { display: flex; align-items: center; gap: 6px; }
    .filter-group label { font-size: 13px; color: #666; }
    .filter-group select { padding: 6px 12px; border: 1px solid #ddd; border-radius: 6px; font-size: 13px; background: white; cursor: pointer; }
    .filter-group select:focus { outline: none; border-color: #1a73e8; }
    .table-wrapper { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    thead { background: #f8f9fa; position: sticky; top: 0; }
    th { padding: 12px 8px; text-align: left; font-weight: 600; color: #555; border-bottom: 2px solid #e9ecef; white-space: nowrap; cursor: pointer; user-select: none; }
    th:hover { background: #e9ecef; }
    th .sort-icon { margin-left: 4px; opacity: 0.4; }
    th.sorted .sort-icon { opacity: 1; }
    td { padding: 10px 8px; border-bottom: 1px solid #f0f0f0; max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    tr:hover { background: #f8f9fa; }
    .risk-badge { display: inline-block; padding: 4px 10px; border-radius: 12px; font-size: 12px; font-weight: 600; }
    .risk-badge.high { background: #fee2e2; color: #dc3545; }
    .risk-badge.medium { background: #fff3cd; color: #856404; }
    .risk-badge.low { background: #d4edda; color: #155724; }
    .method-badge { display: inline-block; padding: 4px 8px; border-radius: 4px; font-size: 11px; background: #e3f2fd; color: #1565c0; }
    .method-badge.longitudinal { background: #e8f5e9; color: #2e7d32; }
    .method-badge.horizontal { background: #fff3e0; color: #e65100; }
    .method-badge.spec_match { background: #f3e5f5; color: #7b1fa2; }
    .no-data { text-align: center; padding: 60px 20px; color: #999; }
    .no-data-icon { font-size: 48px; margin-bottom: 16px; }
    .footer { text-align: center; padding: 20px; color: #999; font-size: 12px; }
    .detail-row { display: none; background: #f8f9fa !important; }
    .detail-row td { padding: 12px 16px; line-height: 1.6; }
    .detail-content { background: white; border-radius: 8px; padding: 16px; border-left: 3px solid #1a73e8; }
    .detail-content p { margin: 6px 0; font-size: 13px; }
    .detail-content strong { color: #333; }
    .calc-section { margin-top: 12px; padding-top: 12px; border-top: 1px dashed #ddd; }
    .calc-section h4 { font-size: 13px; color: #1a73e8; margin-bottom: 8px; }
    .calc-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; margin-top: 8px; }
    .calc-card { background: #f8f9fa; border-radius: 6px; padding: 10px 12px; }
    .calc-card .label { font-size: 11px; color: #666; margin-bottom: 4px; }
    .calc-card .value { font-size: 14px; font-weight: 600; color: #333; }
    .calc-card .formula { font-size: 12px; color: #555; margin-top: 4px; font-family: monospace; background: #fff; padding: 4px 6px; border-radius: 3px; display: inline-block; }
    .threshold-bar { display: flex; align-items: center; gap: 8px; margin-top: 6px; }
    .threshold-bar span { font-size: 11px; color: #666; }
    .threshold-segment { flex: 1; height: 8px; border-radius: 4px; }
    .threshold-segment.low { background: #28a745; }
    .threshold-segment.medium { background: #ffc107; }
    .threshold-segment.high { background: #dc3545; }
    .threshold-marker { position: relative; }
    .threshold-marker::before { content: ''; position: absolute; top: -4px; left: 50%; transform: translateX(-50%); width: 2px; height: 16px; background: #333; }
    .reason-box { background: #fff3cd; border-radius: 6px; padding: 10px 12px; margin-top: 10px; border-left: 3px solid #ffc107; }
    .reason-box .label { font-size: 11px; color: #856404; margin-bottom: 4px; }
    .reason-box .text { font-size: 13px; color: #333; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>高值耗材使用异常检测台账</h1>
      <div class="subtitle">
        <span id="reportDate">生成日期：加载中...</span>
        <span style="margin-left: 20px;">数据来源：高值耗材申领记录 + 手术排台数据</span>
      </div>
    </div>

    <div class="stats-cards">
      <div class="stat-card total">
        <div class="label">异常总数</div>
        <div class="value" id="statTotal">-</div>
        <div class="desc">检测到的所有异常</div>
      </div>
      <div class="stat-card high">
        <div class="label">高危异常</div>
        <div class="value" id="statHigh">-</div>
        <div class="desc">偏离度 > 2σ，需重点关注</div>
      </div>
      <div class="stat-card medium">
        <div class="label">中危异常</div>
        <div class="value" id="statMedium">-</div>
        <div class="desc">偏离度 > 1.5σ，需持续监控</div>
      </div>
      <div class="stat-card low">
        <div class="label">低危异常</div>
        <div class="value" id="statLow">-</div>
        <div class="desc">偏离度 > 1σ，需留意</div>
      </div>
    </div>

    <div class="charts-section">
      <div class="chart-card">
        <h3>各科室异常数量分布</h3>
        <div class="chart-container" id="deptChart"></div>
      </div>
      <div class="chart-card">
        <h3>异常类型分布</h3>
        <div class="chart-container" id="typeChart"></div>
      </div>
      <div class="chart-card">
        <h3>科室-耗材类型异常分布</h3>
        <div class="chart-container" id="radarChart"></div>
      </div>
    </div>

    <div class="table-section">
      <div class="table-header">
        <h3>异常明细清单</h3>
        <div class="filters">
          <div class="filter-group">
            <label>科室筛选：</label>
            <select id="filterDept"><option value="">全部科室</option></select>
          </div>
          <div class="filter-group">
            <label>风险等级：</label>
            <select id="filterRisk">
              <option value="">全部等级</option>
              <option value="high">高危</option>
              <option value="medium">中危</option>
              <option value="low">低危</option>
            </select>
          </div>
          <div class="filter-group">
            <label>检测方法：</label>
            <select id="filterMethod">
              <option value="">全部方法</option>
              <option value="longitudinal">纵向检测</option>
              <option value="horizontal">横向对比</option>
              <option value="spec_match">规格匹配</option>
            </select>
          </div>
        </div>
      </div>
      <div class="table-wrapper">
        <table id="anomalyTable">
          <thead>
            <tr>
              <th data-sort="id">序号<span class="sort-icon">↕</span></th>
              <th data-sort="deptName">科室<span class="sort-icon">↕</span></th>
              <th data-sort="supplyName">耗材名称<span class="sort-icon">↕</span></th>
              <th data-sort="surgeryTypeName">手术类型<span class="sort-icon">↕</span></th>
              <th data-sort="detectionMethod">检测方法<span class="sort-icon">↕</span></th>
              <th data-sort="actualValue">实测值<span class="sort-icon">↕</span></th>
              <th data-sort="baselineValue">基线值<span class="sort-icon">↕</span></th>
              <th data-sort="deviation">偏离度<span class="sort-icon">↕</span></th>
              <th data-sort="riskLevel">风险等级<span class="sort-icon">↕</span></th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody id="anomalyTableBody"></tbody>
        </table>
      </div>
      <div class="no-data" id="noData" style="display: none;">
        <div class="no-data-icon">📋</div>
        <p>暂无异常数据</p>
      </div>
    </div>

    <div class="footer">高值耗材异常检测台账 | 数据仅供参考，请以官方审核结果为准</div>
  </div>

  <script>
    window.REPORT_DATA = ${reportDataLiteral};

    const riskLevelMap = { 'high': '高危', 'medium': '中危', 'low': '低危' };
    const methodMap = { 'longitudinal': '纵向检测', 'horizontal': '横向对比', 'spec_match': '规格匹配' };

    let currentData = [];
    let sortColumn = 'deviation';
    let sortDirection = 'desc';

    function init() {
      loadData();
      renderStats();
      renderDeptChart();
      renderTypeChart();
      renderRadarChart();
      setupFilters();
      setupSorting();
      renderTable();
    }

    function loadData() {
      const data = window.REPORT_DATA;
      if (!data || !data.anomalies || data.anomalies.length === 0) {
        currentData = [];
        return;
      }
      currentData = data.anomalies;
      document.getElementById('reportDate').textContent = '生成日期：' + data.generatedAt;
    }

    function renderStats() {
      const data = window.REPORT_DATA.summary;
      document.getElementById('statTotal').textContent = data.total || 0;
      document.getElementById('statHigh').textContent = data.high || 0;
      document.getElementById('statMedium').textContent = data.medium || 0;
      document.getElementById('statLow').textContent = data.low || 0;
    }

    function renderDeptChart() {
      const chartDom = document.getElementById('deptChart');
      const chart = echarts.init(chartDom);
      const summary = window.REPORT_DATA.summary;
      const byDept = summary.byDept || {};
      const depts = Object.keys(byDept);

      if (depts.length === 0) {
        chartDom.innerHTML = '<div class="no-data"><div class="no-data-icon">📊</div><p>暂无科室数据</p></div>';
        return;
      }

      const highData = depts.map(d => byDept[d].high || 0);
      const mediumData = depts.map(d => byDept[d].medium || 0);
      const lowData = depts.map(d => byDept[d].low || 0);

      chart.setOption({
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
        legend: { data: ['高危', '中危', '低危'], bottom: 0 },
        grid: { left: '3%', right: '4%', bottom: '15%', top: '10%', containLabel: true },
        xAxis: { type: 'category', data: depts.map(d => byDept[d].deptName || d), axisLabel: { rotate: 30, fontSize: 11 } },
        yAxis: { type: 'value', name: '异常数量' },
        series: [
          { name: '高危', type: 'bar', stack: 'total', data: highData, itemStyle: { color: '#dc3545' } },
          { name: '中危', type: 'bar', stack: 'total', data: mediumData, itemStyle: { color: '#ffc107' } },
          { name: '低危', type: 'bar', stack: 'total', data: lowData, itemStyle: { color: '#28a745' } }
        ]
      });
      window.addEventListener('resize', () => chart.resize());
    }

    function renderTypeChart() {
      const chartDom = document.getElementById('typeChart');
      const chart = echarts.init(chartDom);
      const data = window.REPORT_DATA.anomalies || [];

      if (data.length === 0) {
        chartDom.innerHTML = '<div class="no-data"><div class="no-data-icon">📈</div><p>暂无异常类型数据</p></div>';
        return;
      }

      const methodCount = {};
      data.forEach(a => {
        const method = a.detectionMethod || 'unknown';
        methodCount[method] = (methodCount[method] || 0) + 1;
      });

      const pieData = Object.entries(methodCount).map(([key, value]) => ({
        name: methodMap[key] || key,
        value: value
      }));

      chart.setOption({
        tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
        legend: { orient: 'vertical', right: '5%', top: 'center' },
        series: [{
          type: 'pie',
          radius: ['40%', '70%'],
          center: ['35%', '50%'],
          itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 2 },
          label: { show: false },
          emphasis: { label: { show: true, fontSize: 14, fontWeight: 'bold' } },
          data: pieData,
          color: ['#28a745', '#e65100', '#7b1fa2']
        }]
      });
      window.addEventListener('resize', () => chart.resize());
    }

    // 渲染科室-耗材类型雷达图
    function renderRadarChart() {
      const chartDom = document.getElementById('radarChart');
      const chart = echarts.init(chartDom);
      const data = window.REPORT_DATA.anomalies || [];

      if (data.length === 0) {
        chartDom.innerHTML = '<div class="no-data"><div class="no-data-icon">🎯</div><p>暂无雷达数据</p></div>';
        return;
      }

      // 按科室和耗材类型聚合异常数据
      const deptSupplyMap = {};
      const supplyNames = {};
      const deptNames = {};

      data.forEach(a => {
        const deptCode = a.deptCode || 'unknown';
        const supplyCode = a.supplyCode || 'unknown';
        const key = deptCode + '|' + supplyCode;
        const deptName = a.deptName || deptCode;
        const supplyName = a.supplyName || supplyCode;

        deptNames[deptCode] = deptName;
        supplyNames[supplyCode] = supplyName;

        if (!deptSupplyMap[key]) {
          deptSupplyMap[key] = { deptCode, supplyCode, count: 0 };
        }
        deptSupplyMap[key].count++;
      });

      const depts = Object.keys(deptNames);
      const supplies = Object.keys(supplyNames);

      if (depts.length === 0 || supplies.length === 0) {
        chartDom.innerHTML = '<div class="no-data"><div class="no-data-icon">🎯</div><p>暂无雷达数据</p></div>';
        return;
      }

      // 限制显示的耗材类型数量（最多8种）
      const displaySupplies = supplies.slice(0, 8);
      const displayDeptNames = depts.slice(0, 10);

      // 构建雷达图指标（每个科室一个维度）
      const radarIndicator = displayDeptNames.map(dept => ({
        name: deptNames[dept],
        max: Math.max(5, Math.ceil(data.length / displayDeptNames.length))
      }));

      // 构建每个耗材类型的系列数据
      const seriesData = displaySupplies.map((supplyCode, idx) => {
        const values = displayDeptNames.map(dept => {
          const key = dept + '|' + supplyCode;
          return deptSupplyMap[key] ? deptSupplyMap[key].count : 0;
        });
        return {
          name: supplyNames[supplyCode],
          value: values
        };
      });

      // 颜色方案
      const colors = ['#5470c6', '#91cc75', '#fac858', '#ee6666', '#73c0de', '#3ba272', '#fc8452', '#9a60b4'];

      chart.setOption({
        tooltip: {
          trigger: 'item',
          formatter: function(params) {
            if (params.componentType === 'series') {
              let result = '<strong>' + params.seriesName + '</strong><br/>';
              displayDeptNames.forEach((dept, i) => {
                result += dept + ': ' + params.value[i] + ' 个<br/>';
              });
              return result;
            }
            return '';
          }
        },
        legend: {
          data: displaySupplies.map(s => supplyNames[s]),
          bottom: 0,
          type: 'scroll',
          textStyle: { fontSize: 10 }
        },
        radar: {
          indicator: radarIndicator,
          center: ['50%', '45%'],
          radius: '60%'
        },
        series: [{
          type: 'radar',
          data: seriesData.map((s, i) => ({
            name: s.name,
            value: s.value,
            lineStyle: { color: colors[i % colors.length] },
            areaStyle: { color: colors[i % colors.length], opacity: 0.2 },
            itemStyle: { color: colors[i % colors.length] }
          }))
        }]
      });
      window.addEventListener('resize', () => chart.resize());
    }

    function setupFilters() {
      const summary = window.REPORT_DATA.summary;
      const byDept = summary.byDept || {};
      const deptSelect = document.getElementById('filterDept');
      Object.keys(byDept).forEach(deptCode => {
        const opt = document.createElement('option');
        opt.value = deptCode;
        opt.textContent = byDept[deptCode].deptName || deptCode;
        deptSelect.appendChild(opt);
      });
      ['filterDept', 'filterRisk', 'filterMethod'].forEach(id => {
        document.getElementById(id).addEventListener('change', renderTable);
      });
    }

    function setupSorting() {
      document.querySelectorAll('th[data-sort]').forEach(th => {
        th.addEventListener('click', () => {
          const column = th.dataset.sort;
          if (sortColumn === column) {
            sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
          } else {
            sortColumn = column;
            sortDirection = 'desc';
          }
          document.querySelectorAll('th').forEach(el => el.classList.remove('sorted'));
          th.classList.add('sorted');
          renderTable();
        });
      });
    }

    function renderTable() {
      const tbody = document.getElementById('anomalyTableBody');
      const noDataEl = document.getElementById('noData');
      const tableEl = document.getElementById('anomalyTable');

      const filterDept = document.getElementById('filterDept').value;
      const filterRisk = document.getElementById('filterRisk').value;
      const filterMethod = document.getElementById('filterMethod').value;

      let filtered = currentData.filter(item => {
        if (filterDept && item.deptCode !== filterDept) return false;
        if (filterRisk && item.riskLevel !== filterRisk) return false;
        if (filterMethod && item.detectionMethod !== filterMethod) return false;
        return true;
      });

      filtered.sort((a, b) => {
        let aVal = a[sortColumn];
        let bVal = b[sortColumn];
        if (typeof aVal === 'string') aVal = aVal.toLowerCase();
        if (typeof bVal === 'string') bVal = bVal.toLowerCase();
        if (aVal < bVal) return sortDirection === 'asc' ? -1 : 1;
        if (aVal > bVal) return sortDirection === 'asc' ? 1 : -1;
        return 0;
      });

      if (filtered.length === 0) {
        noDataEl.style.display = 'block';
        tableEl.style.display = 'none';
        return;
      }
      noDataEl.style.display = 'none';
      tableEl.style.display = 'table';

      tbody.innerHTML = filtered.map((item, idx) => {
        const deviationText = typeof item.deviation === 'number'
          ? (item.deviation > 0 ? '+' : '') + item.deviation.toFixed(2) + 'σ'
          : '-';

        // 生成检测方法对应的计算公式说明
        const methodFormula = getMethodFormula(item.detectionMethod, item);
        const riskCriteria = getRiskCriteria(item.detectionMethod);

        return \`
          <tr>
            <td>\${idx + 1}</td>
            <td title="\${item.deptName}">\${item.deptName}</td>
            <td title="\${item.supplyName}">\${item.supplyName}</td>
            <td title="\${item.surgeryTypeName}">\${item.surgeryTypeName || '-'}</td>
            <td><span class="method-badge \${item.detectionMethod}">\${methodMap[item.detectionMethod] || item.detectionMethod}</span></td>
            <td>\${item.actualValue}</td>
            <td>\${item.baselineValue}</td>
            <td style="color: \${item.deviation > 0 ? '#dc3545' : '#28a745'}; font-weight: 600;">\${deviationText}</td>
            <td><span class="risk-badge \${item.riskLevel}">\${riskLevelMap[item.riskLevel] || item.riskLevel}</span></td>
            <td><button onclick="toggleDetail(this)" style="padding: 4px 8px; border: none; background: #e3f2fd; color: #1565c0; border-radius: 4px; cursor: pointer; font-size: 12px;">详情</button></td>
          </tr>
          <tr class="detail-row">
            <td colspan="10">
              <div class="detail-content">
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">
                  <div>
                    <p><strong>异常ID：</strong>\${item.id}</p>
                    <p><strong>科室：</strong>\${item.deptName} (\${item.deptCode})</p>
                    <p><strong>耗材：</strong>\${item.supplyName} (\${item.supplyCode})</p>
                    <p><strong>规格：</strong>\${item.spec || '-'}</p>
                  </div>
                  <div>
                    <p><strong>手术类型：</strong>\${item.surgeryTypeName || '-'} (\${item.surgeryTypeCode || '-'})</p>
                    <p><strong>检测方法：</strong>\${methodMap[item.detectionMethod] || item.detectionMethod}</p>
                    <p><strong>检测日期：</strong>\${item.detectionDate || '-'}</p>
                  </div>
                </div>

                <div class="calc-section">
                  <h4>📐 计算过程</h4>
                  <div class="calc-grid">
                    <div class="calc-card">
                      <div class="label">实测值（Actual）</div>
                      <div class="value">\${item.actualValue}</div>
                    </div>
                    <div class="calc-card">
                      <div class="label">基线值（Baseline / Mean）</div>
                      <div class="value">\${item.baselineValue}</div>
                    </div>
                    <div class="calc-card">
                      <div class="label">偏离度（Deviation）</div>
                      <div class="value" style="color: \${item.deviation > 0 ? '#dc3545' : '#28a745'};">\${deviationText}</div>
                      <div class="formula">\${methodFormula}</div>
                    </div>
                  </div>
                </div>

                <div class="calc-section">
                  <h4>⚠️ 风险等级判定依据</h4>
                  <div style="margin-bottom: 8px;">
                    <div style="display: flex; gap: 8px; margin-bottom: 8px;">
                      <div style="flex: 1; text-align: center; padding: 6px; background: #d4edda; border-radius: 4px 0 0 4px;">
                        <div style="font-size: 11px; color: #155724;">低危阈值</div>
                        <div style="font-size: 13px; font-weight: 600; color: #155724;">&gt; 1σ</div>
                      </div>
                      <div style="flex: 1; text-align: center; padding: 6px; background: #fff3cd; border-radius: 0;">
                        <div style="font-size: 11px; color: #856404;">中危阈值</div>
                        <div style="font-size: 13px; font-weight: 600; color: #856404;">&gt; 1.5σ</div>
                      </div>
                      <div style="flex: 1; text-align: center; padding: 6px; background: #fee2e2; border-radius: 0 4px 4px 0;">
                        <div style="font-size: 11px; color: #dc3545;">高危阈值</div>
                        <div style="font-size: 13px; font-weight: 600; color: #dc3545;">&gt; 2σ</div>
                      </div>
                    </div>
                    <div style="display: flex; align-items: center; gap: 8px;">
                      <span style="font-size: 11px; color: #666;">当前偏离度：</span>
                      <div style="flex: 1; height: 8px; background: #e9ecef; border-radius: 4px; position: relative; max-width: 300px;">
                        <div style="position: absolute; left: 0; top: 0; height: 100%; width: \${Math.min(100, Math.max(0, (item.deviation / 3) * 100))}%; background: \${item.riskLevel === 'high' ? '#dc3545' : item.riskLevel === 'medium' ? '#ffc107' : '#28a745'}; border-radius: 4px;"></div>
                      </div>
                      <span style="font-size: 12px; font-weight: 600; color: \${item.riskLevel === 'high' ? '#dc3545' : item.riskLevel === 'medium' ? '#856404' : '#155724'};">\${riskLevelMap[item.riskLevel]}</span>
                    </div>
                  </div>
                  <div style="font-size: 12px; color: #666; margin-top: 6px;">
                    <strong>判定规则：</strong>\${riskCriteria}
                  </div>
                </div>

                \${item.reason ? \`
                <div class="reason-box">
                  <div class="label">📋 异常原因分析</div>
                  <div class="text">\${item.reason}</div>
                </div>
                \` : ''}
              </div>
            </td>
          </tr>
        \`;
      }).join('');
    }

    /**
     * 获取检测方法对应的计算公式说明
     */
    function getMethodFormula(method, item) {
      switch (method) {
        case 'longitudinal':
          return '(Actual - Mean) / StdDev = (' + item.actualValue + ' - ' + item.baselineValue + ') / σ';
        case 'horizontal':
          return '(Dept_Avg - Overall_Avg) / Overall_StdDev = (' + item.actualValue + ' - ' + item.baselineValue + ') / σ';
        case 'spec_match':
          return 'Quantity vs Recommended Range: 验证是否在推荐用量范围内';
        default:
          return '(Actual - Baseline) / StdDev';
      }
    }

    /**
     * 获取检测方法对应的风险判定规则说明
     */
    function getRiskCriteria(method) {
      switch (method) {
        case 'longitudinal':
          return '纵向检测：根据该耗材历史用量基线计算，高危 = 实测值 > 均值+2σ，中危 = 均值+1.5σ，低危 = 均值+1σ';
        case 'horizontal':
          return '横向对比：比较同一手术类型下不同科室的耗材用量，高危 = 科室均值 > 全局均值+2σ，中危 = 全局均值+1.5σ，低危 = 全局均值+1σ';
        case 'spec_match':
          return '规格匹配：根据耗材-手术映射表推荐用量验证，高危 = 超出推荐范围150%以上或低于50%，中危 = 超出120%或低于80%，低危 = 超出110%或低于90%';
        default:
          return '根据偏离度判定风险等级';
      }
    }

    function toggleDetail(btn) {
      const row = btn.closest('tr').nextElementSibling;
      if (row.classList.contains('detail-row')) {
        row.style.display = row.style.display === 'none' ? 'table-row' : 'none';
        btn.textContent = row.style.display === 'none' ? '详情' : '收起';
      }
    }

    document.addEventListener('DOMContentLoaded', init);
  </script>
</body>
</html>`;
}

/**
 * 生成独立的 HTML 台账文件
 * 将 JSON 数据直接嵌入 HTML，无需 Web 服务器即可打开
 * @param anomaliesPath 异常 JSON 文件路径
 * @param summaryPath 摘要 JSON 文件路径
 * @param outputPath 输出 HTML 文件路径
 */
export async function generateStandaloneHTML(
  anomaliesPath: string,
  summaryPath: string,
  outputPath: string
): Promise<void> {
  // 读取 JSON 数据
  const anomalies = readJsonFile<AnomalyRecord[]>(anomaliesPath);
  const summary = readJsonFile<AnomalySummary>(summaryPath);

  // 生成时间
  const generatedAt = new Date().toLocaleString('zh-CN');

  // 生成 HTML 内容
  const htmlContent = generateHtmlContent(generatedAt, summary, anomalies);

  // 确保输出目录存在
  const outputDir = path.dirname(outputPath);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // 写入文件
  await fs.promises.writeFile(outputPath, htmlContent, 'utf-8');
}