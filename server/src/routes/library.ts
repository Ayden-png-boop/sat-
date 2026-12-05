import { Router } from 'express';
import { query, queryOne } from '../db';
import { ah } from '../http';

const router = Router();

/** 题库概览：各题库词数 + 真题统计（小程序首页用） */
router.get(
  '/meta',
  ah(async (_req, res) => {
    const [wordCount, paperCount, years, banks] = await Promise.all([
      queryOne<{ n: number }>('SELECT COUNT(*) AS n FROM words'),
      queryOne<{ n: number }>('SELECT COUNT(*) AS n FROM past_papers'),
      query<any>('SELECT year, COUNT(*) AS n FROM past_papers GROUP BY year ORDER BY year'),
      query<any>('SELECT bank_id, COUNT(*) AS n FROM word_banks GROUP BY bank_id'),
    ]);
    const yearList = years.map(y => ({ year: y.year, count: y.n }));
    res.json({
      wordCount: wordCount?.n || 0,
      paperCount: paperCount?.n || 0,
      yearRange:
        yearList.length > 0 ? `${yearList[0].year}-${yearList[yearList.length - 1].year}` : '',
      years: yearList,
      banks: Object.fromEntries(banks.map(b => [b.bank_id, b.n])),
    });
  }),
);

/** 各题库的单词 id 列表：小程序用它计算每个题库的学习进度（同一题库只算一次，客户端缓存） */
router.get(
  '/bank-ids',
  ah(async (req, res) => {
    const bank = String(req.query.bank || '');
    const rows = await query<any>(
      bank
        ? 'SELECT bank_id, word_id FROM word_banks WHERE bank_id = ? ORDER BY sort_order, word_id'
        : 'SELECT bank_id, word_id FROM word_banks ORDER BY bank_id, sort_order, word_id',
      bank ? [bank] : [],
    );
    const ids: Record<string, number[]> = {};
    for (const row of rows) {
      if (!ids[row.bank_id]) ids[row.bank_id] = [];
      ids[row.bank_id].push(row.word_id);
    }
    res.json({ ids });
  }),
);

/** 按题库分页取词 */
router.get(
  '/words',
  ah(async (req, res) => {
    const bank = String(req.query.bank || '');
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(200, Math.max(1, Number(req.query.pageSize || 50)));
    const offset = (page - 1) * pageSize;
    const ids = String(req.query.ids || '');

    if (ids) {
      const list = ids
        .split(',')
        .map(v => Number(v.trim()))
        .filter(v => Number.isFinite(v) && v > 0);
      if (list.length === 0) {
        res.json({ total: 0, page, pageSize, words: [] });
        return;
      }
      const rows = await query<any>('SELECT * FROM words WHERE id IN (?)', [list]);
      res.json({ total: list.length, page, pageSize, words: rows.map(mapWord) });
      return;
    }

    if (bank) {
      const totalRow = await queryOne<{ n: number }>('SELECT COUNT(*) AS n FROM word_banks WHERE bank_id = ?', [bank]);
      const rows = await query<any>(
        `SELECT w.* FROM word_banks b JOIN words w ON w.id = b.word_id
         WHERE b.bank_id = ? ORDER BY b.sort_order, b.word_id LIMIT ? OFFSET ?`,
        [bank, pageSize, offset],
      );
      res.json({ total: totalRow?.n || 0, page, pageSize, words: rows.map(mapWord) });
      return;
    }

    const totalRow = await queryOne<{ n: number }>('SELECT COUNT(*) AS n FROM words');
    const rows = await query<any>('SELECT * FROM words ORDER BY id LIMIT ? OFFSET ?', [pageSize, offset]);
    res.json({ total: totalRow?.n || 0, page, pageSize, words: rows.map(mapWord) });
  }),
);

/** 历年真题：可按年份 / 词 id 查询 */
router.get(
  '/papers',
  ah(async (req, res) => {
    const year = Number(req.query.year || 0);
    const wordId = Number(req.query.wordId || 0);
    const limit = Math.min(200, Math.max(1, Number(req.query.limit || 20)));
    const random = String(req.query.random || '') === '1';

    const where: string[] = [];
    const params: any[] = [];
    if (year) {
      where.push('year = ?');
      params.push(year);
    }
    if (wordId) {
      where.push('word_id = ?');
      params.push(wordId);
    }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const order = random ? 'ORDER BY RAND()' : 'ORDER BY year DESC, id';
    const rows = await query<any>(`SELECT * FROM past_papers ${clause} ${order} LIMIT ?`, [...params, limit]);

    res.json({
      papers: rows.map(r => ({
        id: r.id,
        wordId: r.word_id,
        word: r.word,
        type: r.type,
        passage: r.passage,
        passageZh: r.passage_zh,
        options: typeof r.options === 'string' ? JSON.parse(r.options) : r.options,
        answerIndex: r.answer_index,
        explanation: r.explanation,
        source: r.source,
        year: r.year,
        region: r.region,
      })),
    });
  }),
);

interface WordRow {
  id: number;
  word: string;
  phonetic: string;
  meaning: string;
  example: string | null;
  example_meaning: string | null;
}

function mapWord(r: WordRow) {
  return {
    id: r.id,
    word: r.word,
    phonetic: r.phonetic,
    meaning: r.meaning,
    example: r.example || '',
    exampleMeaning: r.example_meaning || '',
  };
}

export default router;
