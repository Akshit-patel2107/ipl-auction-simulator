import { validateSeasonDatabase } from './players.js';

async function main() {
  const r26 = await validateSeasonDatabase('IPL_2026_MINI');
  const r25 = await validateSeasonDatabase('IPL_2025_MEGA');
  console.log('=== IPL 2026 MINI VALIDATION ===');
  console.log(JSON.stringify(r26, null, 2));
  console.log('=== IPL 2025 MEGA VALIDATION ===');
  console.log(JSON.stringify(r25, null, 2));
  if (!r26.passed || !r25.passed) {
    process.exit(1);
  }
}

main().then(() => process.exit(0));
