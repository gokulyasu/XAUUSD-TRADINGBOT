import { ReportGenerator } from '../src/reports/reportGenerator.js';
import fs from 'fs';

const htmlReport = ReportGenerator.generateHTMLReport('paper');
const textReport = ReportGenerator.generateTextReport('paper');

// Save HTML to file for viewing
fs.writeFileSync('./reports_sample.html', htmlReport);
console.log('✅ HTML report generated and saved to reports_sample.html');
console.log('\n📊 TEXT REPORT PREVIEW:\n');
console.log(textReport);
