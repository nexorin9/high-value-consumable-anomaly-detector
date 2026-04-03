# High-Value Consumable Anomaly Detection Ledger

## Project Overview

High-Value Consumable Anomaly Detection Ledger — integrates consumable requisition records with surgical scheduling data to establish baselines for "surgery type - consumable type - usage quantity," detecting abnormal deviations (longitudinal usage anomalies,横向科室对比, specification matching), generating department-level consumable anomaly reports with PDF export and visual ledger browsing.

## Features

- **Longitudinal Anomaly Detection**: Establishes usage baselines based on historical data to detect abnormal deviations in individual consumable usage
- **Horizontal Department Comparison**: Compares consumable usage across different departments for the same surgery type to identify department-level anomalies
- **Specification Matching Validation**: Validates mapping between consumable specifications and surgery types to identify mismatches or overages
- **Multi-Format Report Export**: Supports three output formats — PDF, Excel, and HTML ledger
- **Visual Browsing**: HTML ledger supports chart visualization and detail table filtering/sorting

## Tech Stack

- Node.js / TypeScript
- ExcelJS (Excel Reports)
- PDFKit (PDF Reports)
- ECharts (Visualization Charts)
- simple-statistics (Statistical Analysis)

## Installation

```bash
npm install
```

## Usage

### Preparing Data Files

Prepare three CSV files:

1. **Surgery Scheduling Data** (`surgery.csv`)
   - Fields: Surgery Date, Surgery Type Code, Surgery Type Name, Department Code, Department Name, Lead Surgeon, Operating Room

2. **Consumable Requisition Data** (`supply.csv`)
   - Fields: Requisition Date, Department Code, Department Name, Consumable Code, Consumable Name, Specification, Unit, Quantity, Associated Surgery Date

3. **Consumable-Surgery Mapping Table** (`mapping.csv`)
   - Fields: Surgery Type Code, Consumable Code, Consumable Name, Specification, Recommended Min Quantity, Recommended Max Quantity

### Running Detection

```bash
# Compile TypeScript
npm run build

# Run detection
node dist/index.js --surgery data/surgery_sample.csv --supply data/supply_sample.csv --mapping data/mapping_sample.csv --output reports/ --format both
```

### Command Line Arguments

| Argument | Description | Required |
|----------|-------------|----------|
| `-s, --surgery <file>` | Surgery scheduling data CSV path | Yes |
| `-u, --supply <file>` | Consumable requisition data CSV path | Yes |
| `-m, --mapping <file>` | Consumable-surgery mapping table CSV path | Yes |
| `-o, --output <dir>` | Output directory path | Yes |
| `-f, --format <format>` | Report format: `pdf`, `html`, `excel`, `both` | Yes |
| `-v, --verbose` | Output detailed logs (shows loaded counts, skipped records, insufficient baseline groups, etc.) | No |
| `--skip-mapping` | Skip specification matching step when mapping table is missing or not needed | No |
| `--surgery-delay <seconds>` | Surgery data loading simulation delay (for testing, default 0) | No |
| `--supply-delay <seconds>` | Consumable data loading simulation delay (for testing, default 0) | No |

### Output File Description

After running, the following files will be generated in the specified output directory:

| File | Format | Use Case |
|------|--------|----------|
| `anomaly-report.pdf` | PDF | Suitable for printing, archiving, email sending, or submitting to upper management or department heads. Includes cover statistics card, anomaly detail paginated tables, and improvement suggestions page. |
| `anomaly-report.xlsx` | Excel | Suitable for further data analysis, filtering, and exporting to medical insurance office or quality control department. Contains "Anomaly Details" and "Department Statistics" sheets with filtering and conditional formatting. |
| `anomaly-report.html` | HTML | Suitable for interactive browsing on computer without printer or Excel. Can be opened directly in browser. Supports chart visualization (department anomaly bar charts, anomaly type distribution pie charts) and detail table filtering/sorting. |

> **Tip**: Use `--format both` to generate both PDF and HTML formats simultaneously, meeting both archival and interactive needs.

## Sample Data

The project includes simulated sample data in the `data/` directory:

- `surgery_sample.csv` — 50 surgery scheduling records
- `supply_sample.csv` — 200 consumable requisition records
- `mapping_sample.csv` — 10 consumable-surgery mapping relationships

You can run the test directly:

```bash
npm run build
node dist/index.js --surgery data/surgery_sample.csv --supply data/supply_sample.csv --mapping data/mapping_sample.csv --output reports/ --format both
```

## CSV Format Specification

### Surgery Scheduling Data Required Fields

| Field Name | Description | Format |
|------------|-------------|--------|
| Surgery Date | Scheduled surgery date | YYYY-MM-DD |
| Surgery Type Code | Unique identifier for surgery type | String |
| Surgery Type Name | Display name for surgery type | String |
| Department Code | Unique department identifier | String |
| Department Name | Department display name | String |

### Consumable Requisition Data Required Fields

| Field Name | Description | Format |
|------------|-------------|--------|
| Requisition Date | Date of consumable requisition | YYYY-MM-DD |
| Department Code | Department identifier | String |
| Department Name | Department name | String |
| Consumable Code | Unique consumable identifier | String |
| Consumable Name | Consumable display name | String |
| Specification | Consumable specification | String |
| Unit | Measurement unit | String |
| Quantity | Requisition quantity | Number |
| Associated Surgery Date | Associated surgery date (optional, if empty it's non-surgical consumable) | YYYY-MM-DD |

## Risk Level Description

- **High Risk**: Deviation > 2σ, exceeding two standard deviations from baseline mean
- **Medium Risk**: Deviation > 1.5σ, exceeding 1.5 standard deviations from baseline mean
- **Low Risk**: Deviation > 1σ, exceeding one standard deviation from baseline mean

## Notes

### Data Security (Important)

- **Data Anonymization**: All input data must be anonymized before use. This tool does not handle data anonymization. Please ensure that CSV files do not contain sensitive information such as patient names, ID numbers, or specific medical records.
- **Local Execution**: All data processing is done locally; no data is sent to any external server.
- **Output Files**: Generated reports also contain aggregated information such as departments, consumables, and amounts from the original data. Please handle according to hospital data management regulations.

### Usage Limitations

- Baseline calculation requires at least 5 historical data samples; groups with insufficient samples will be skipped or use lenient thresholds
- The mapping table is optional; without it, specification matching validation will be skipped (longitudinal and horizontal detection will still run normally)
- It is recommended to run detection once a month to continuously accumulate baseline data and improve detection accuracy

## License

MIT License

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
