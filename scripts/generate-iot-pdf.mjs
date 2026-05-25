import { mdToPdf } from 'md-to-pdf';
import path from 'path';
import fs from 'fs';

const root = process.cwd();
const input = path.join(root, 'docs', 'iot', 'IoT-MQTT-Handoff.md');
const output = path.join(root, 'docs', 'iot', 'Shutter-Studio-IoT-Handoff.pdf');

if (!fs.existsSync(input)) {
  console.error('Missing IoT handoff markdown at', input);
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
  console.log('IoT PDF generated:', result.filename);
} else {
  console.log('IoT PDF generated:', output);
}
