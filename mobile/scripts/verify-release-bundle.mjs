import fs from 'node:fs';
import path from 'node:path';

const distDir = path.join(process.cwd(), '.expo-release-check', '_expo', 'static', 'js', 'android');

if (!fs.existsSync(distDir)) {
  console.error('Missing .expo-release-check JS directory. Run expo export --no-bytecode first.');
  process.exit(1);
}

const jsFiles = fs.readdirSync(distDir).filter((f) => f.endsWith('.js'));
if (jsFiles.length === 0) {
  console.error('No exported JS bundle found.');
  process.exit(1);
}

const bundle = fs.readFileSync(path.join(distDir, jsFiles[0]), 'utf8');

const FORBIDDEN_DEV_MARKERS = [
  { label: 'DesignSystemScreen', marker: 'Mandatory Feedback States' },
  { label: 'student/home/devFixtures', marker: 'STUDENT_HOME_DEV_SAMPLE_MARKER' },
  { label: 'faculty/home/devFixtures', marker: 'FACULTY_HOME_DEV_SAMPLE_MARKER' },
  { label: 'timetable/devFixtures', marker: 'TIMETABLE_DEV_SAMPLE_MARKER' },
  { label: 'attendance/devFixtures', marker: 'ATTENDANCE_DEV_SAMPLE_MARKER' },
  { label: 'assignments/devFixtures', marker: 'ASSIGNMENTS_DEV_SAMPLE_MARKER' },
  { label: 'materials/devFixtures', marker: 'MATERIALS_DEV_SAMPLE_MARKER' },
  { label: 'announcements/devFixtures', marker: 'ANNOUNCEMENTS_DEV_SAMPLE_MARKER' },
];

let failed = false;
for (const entry of FORBIDDEN_DEV_MARKERS) {
  const present = bundle.includes(entry.marker);
  console.log(`${entry.label}: ${present ? 'LEAKED' : 'EXCLUDED'}`);
  if (present) failed = true;
}

if (failed) {
  process.exit(1);
}
