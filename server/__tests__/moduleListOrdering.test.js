/**
 * §C301 part 1: Ritill lists a chapter's modules in document order.
 *
 * `segmentParser.listChapterModules` returns `02-for-mt/` in `fs.readdirSync` order, and module ids
 * do not follow sections: chemistry's 1.6 is m68683 and its 1.5 is m68690, so Ritill showed 1.6
 * before 1.5 (PR #367's audit of 2026-08-06; seen again on 2026-12-06). `enrichModules`, which the
 * segment editor and the localization editor both call after listing a chapter, sorts the list.
 *
 * The ids and sections below are literals read from the committed book data
 * (`server/data/efnafraedi-2e.json`), not computed by the code under test.
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { enrichModules } = require('../services/bookDataLoader');

const listed = (ids) => ids.map((moduleId) => ({ moduleId }));
const order = (mods) => mods.map((m) => m.moduleId);

describe('enrichModules puts a chapter in document order', () => {
  it('shows chemistry 1.5 before 1.6 although 1.6 has the lower module id', () => {
    const mods = listed(['m68663', 'm68664', 'm68667', 'm68670', 'm68674', 'm68683', 'm68690']);
    enrichModules('efnafraedi-2e', mods);
    expect(order(mods)).toEqual([
      'm68663',
      'm68664',
      'm68667',
      'm68670',
      'm68674',
      'm68690',
      'm68683',
    ]);
  });

  it('compares sections as numbers, so 18.10 follows 18.9 and not 18.1', () => {
    // Listed in the order a string comparison of their sections would give.
    const mods = listed([
      'm68829', // 18.1
      'm68838', // 18.10
      'm68839', // 18.11
      'm68840', // 18.12
      'm68830', // 18.2
      'm68831', // 18.3
      'm68832', // 18.4
      'm68833', // 18.5
      'm68834', // 18.6
      'm68835', // 18.7
      'm68836', // 18.8
      'm68837', // 18.9
      'm68828', // intro
    ]);
    enrichModules('efnafraedi-2e', mods);
    expect(order(mods)).toEqual([
      'm68828',
      'm68829',
      'm68830',
      'm68831',
      'm68832',
      'm68833',
      'm68834',
      'm68835',
      'm68836',
      'm68837',
      'm68838',
      'm68839',
      'm68840',
    ]);
  });

  it('keeps the chapter metadata unit first, where a directory listing has always put it', () => {
    const mods = listed(['m68683', 'm68664', 'chapter-metadata', 'm68663']);
    enrichModules('efnafraedi-2e', mods);
    expect(order(mods)).toEqual(['chapter-metadata', 'm68663', 'm68664', 'm68683']);
  });

  it('puts a module the book data does not know after the known ones, and drops nothing', () => {
    const mods = listed(['m99999', 'm68690', 'm68664']);
    enrichModules('efnafraedi-2e', mods);
    expect(order(mods)).toEqual(['m68664', 'm68690', 'm99999']);
  });
});
