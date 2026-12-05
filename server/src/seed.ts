import { pool } from './db';
import { satWords, BANK_WORD_IDS } from '../../src/data';
import { PAST_PAPERS } from '../../src/pastPapers';

/** 分批写入，避免单条 SQL 过大 */
async function bulkInsert(sqlPrefix: string, rows: any[][], chunkSize = 400) {
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    await pool.query(`${sqlPrefix} VALUES ?`, [chunk]);
  }
}

async function main() {
  console.log(`准备导入：${satWords.length} 个单词，${PAST_PAPERS.length} 道真题`);

  await bulkInsert(
    `INSERT INTO words (id, word, phonetic, meaning, example, example_meaning)`,
    satWords.map(w => [w.id, w.word, w.phonetic || '', w.meaning || '', w.example || null, w.exampleMeaning || null]),
  );

  const bankRows: any[][] = [];
  for (const [bankId, ids] of Object.entries(BANK_WORD_IDS as Record<string, number[]>)) {
    (ids || []).forEach((wordId, index) => bankRows.push([bankId, wordId, index]));
  }
  await bulkInsert('INSERT IGNORE INTO word_banks (bank_id, word_id, sort_order)', bankRows);

  await bulkInsert(
    `INSERT INTO past_papers
       (id, word_id, word, type, passage, passage_zh, options, answer_index, explanation, source, year, region)`,
    PAST_PAPERS.map(p => [
      p.id,
      p.wordId,
      p.word,
      p.type,
      p.passage,
      p.passageZh,
      JSON.stringify(p.options),
      p.answerIndex,
      p.explanation,
      p.source,
      p.year,
      p.region,
    ]),
  );

  const [wordCount] = await pool.query<any[]>('SELECT COUNT(*) AS n FROM words');
  const [paperCount] = await pool.query<any[]>('SELECT COUNT(*) AS n FROM past_papers');
  const [bankCount] = await pool.query<any[]>('SELECT COUNT(*) AS n FROM word_banks');
  console.log(`导入完成：words ${wordCount[0].n} 行，past_papers ${paperCount[0].n} 行，word_banks ${bankCount[0].n} 行`);

  await pool.end();
}

main().catch(async e => {
  console.error('导入失败：', e.message);
  await pool.end().catch(() => undefined);
  process.exit(1);
});
