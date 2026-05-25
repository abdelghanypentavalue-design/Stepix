import { mdToPdf } from 'md-to-pdf';
import path from 'path';
import fs from 'fs';

const root = process.cwd();
const input = path.join(root, 'docs', 'report', 'REPORT.md');
const output = path.join(root, 'docs', 'Shutter-Studio-Engineering-Report.pdf');

if (!fs.existsSync(input)) {
  console.error('Missing report markdown at', input);
  process.exit(1);
}

const result = await mdToPdf(
  { path: input },
  {
    dest: output,
    stylesheet: [path.join(root, 'docs', 'report', 'report.css')],
    pdf_options: {
      format: 'A4',
      margin: '14mm',
      printBackground: true,
    },
  }
);

if (result?.filename) {
  console.log('PDF generated:', result.filename);
} else {
  console.log('PDF generated:', output);
}

