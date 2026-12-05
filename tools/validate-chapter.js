#!/usr/bin/env node

/**
 * validate-chapter.js
 *
 * Validates chapter structure and content for publication readiness.
 * Performs comprehensive checks on markdown files before publication.
 *
 * Usage:
 *   node tools/validate-chapter.js <book> <chapter> [options]
 *   node tools/validate-chapter.js efnafraedi 1 --track faithful
 *
 * Options:
 *   --track <track>   Publication track: mt-preview, faithful, localized (default: faithful)
 *   --strict          Treat warnings as errors (exit code 1)
 *   --json            Output as JSON
 *   --fix             Auto-fix where possible
 *   -h, --help        Show help
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import {
  detectMathMLNumberFormat,
  localizeNumbersInMathML,
  verifyLocalization,
} from './lib/mathml-to-latex.js';

const require = createRequire(import.meta.url);
const { normalizeChapter, chapterDir, cliChapterArg } = require('../server/lib/chapterLabel');
const { trackSourceDirFor } = require('./lib/served-layer.cjs');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ============================================================================
// Configuration
// ============================================================================

const PROJECT_ROOT = path.join(__dirname, '..');

// Publication output dirs are BARE (`<pubDir>/chapters/05`, `.../appendices`),
// unlike the ch-prefixed source/structure dirs. chapterDir() gives the ch-form,
// so the bare pub form needs its own builder. Do NOT unify the two — see
// server/services/publicationService.js getPublicationStatus() for the same split.
const pubChapterDirName = (ch) => (ch === -1 ? 'appendices' : String(ch).padStart(2, '0'));

// Severity levels
const SEVERITY = {
  ERROR: 'error',
  WARNING: 'warning',
  INFO: 'info',
};

// Publication tracks and where each publishes. A track's SOURCE directory is not listed here:
// it comes from tools/lib/served-layer.cjs through `trackConfigFor`, because the preview's source
// is the book's served layer (§C291), the setting the server's inject runner and readiness check
// and the command-line inject also read. Read a track's config through `trackConfigFor`.
const TRACKS = Object.freeze({
  'mt-preview': Object.freeze({ pubDir: '05-publication/mt-preview' }),
  faithful: Object.freeze({ pubDir: '05-publication/faithful' }),
  localized: Object.freeze({ pubDir: '05-publication/localized' }),
});

/**
 * A track's directories for one book: `sourceDir` (from served-layer.cjs) and `pubDir`.
 * @param {string} book
 * @param {string} track
 * @returns {{sourceDir: string, pubDir: string} | null} null for an unknown track
 */
function trackConfigFor(book, track) {
  if (!Object.hasOwn(TRACKS, track)) return null;
  return { sourceDir: trackSourceDirFor(book, track), pubDir: TRACKS[track].pubDir };
}

// ============================================================================
// Validators
// ============================================================================

/**
 * Validator definition format:
 * {
 *   name: 'validator-name',
 *   severity: SEVERITY.ERROR | SEVERITY.WARNING | SEVERITY.INFO,
 *   check: async (context) => [{ file, line, message, fix? }]
 * }
 */

const VALIDATORS = {
  'files-exist': {
    severity: SEVERITY.ERROR,
    description: 'Required IS segment files are present',
    check: async ({ book, chapter: _chapter, track, chapterDir, projectRoot }) => {
      const issues = [];
      const trackConfig = trackConfigFor(book, track);
      const root = projectRoot || PROJECT_ROOT;
      const sourceDir = path.join(root, 'books', book, trackConfig.sourceDir, chapterDir);

      // Check if source directory exists
      if (!fs.existsSync(sourceDir)) {
        issues.push({
          file: sourceDir,
          message: `Source directory not found for ${track} track`,
        });
        return issues;
      }

      // Source directories contain module-based segment files (m68663-segments.is.md),
      // not section-based files. Match the pattern used by publicationService.checkTrackReadiness().
      const segmentFiles = fs
        .readdirSync(sourceDir)
        .filter((f) => f.match(/^m\d+-segments\.is\.md$/));

      if (segmentFiles.length === 0) {
        issues.push({
          file: chapterDir,
          message: `No IS segment files (m*-segments.is.md) found in ${trackConfig.sourceDir}/${chapterDir}`,
        });
      }

      return issues;
    },
  },

  frontmatter: {
    severity: SEVERITY.ERROR,
    description: 'Valid YAML frontmatter with required fields',
    check: async ({ book, chapter: _chapter, track, chapterDir, projectRoot }) => {
      const issues = [];
      const trackConfig = trackConfigFor(book, track);
      const root = projectRoot || PROJECT_ROOT;
      const sourceDir = path.join(root, 'books', book, trackConfig.sourceDir, chapterDir);

      if (!fs.existsSync(sourceDir)) {
        return issues;
      }

      // Skip segment files — they use <!-- SEG:... --> format, not YAML frontmatter. Every
      // `*-segments.*` file, not only `m<digits>-segments.*`: a chapter's
      // `chapter-metadata-segments.is.md` is one too, and failing it refused the server's publish
      // route for every chapter that has one (§C293).
      const files = fs
        .readdirSync(sourceDir)
        .filter((f) => f.endsWith('.md') && !/-segments\./.test(f));

      for (const file of files) {
        const filePath = path.join(sourceDir, file);
        const content = fs.readFileSync(filePath, 'utf-8');

        // Check for frontmatter
        if (!content.startsWith('---')) {
          issues.push({
            file,
            line: 1,
            message: 'Missing YAML frontmatter (file must start with ---)',
          });
          continue;
        }

        // Extract frontmatter
        const fmMatch = content.match(/^---\n([\s\S]*?)\n---/);
        if (!fmMatch) {
          issues.push({
            file,
            line: 1,
            message: 'Malformed frontmatter (missing closing ---)',
          });
          continue;
        }

        const frontmatter = fmMatch[1];

        // Check required fields
        const requiredFields = ['title'];
        for (const field of requiredFields) {
          const fieldPattern = new RegExp(`^${field}:`, 'm');
          if (!fieldPattern.test(frontmatter)) {
            issues.push({
              file,
              line: 1,
              message: `Missing required frontmatter field: ${field}`,
            });
          }
        }

        // Check for empty title
        const titleMatch = frontmatter.match(/^title:\s*["']?([^"'\n]*)["']?\s*$/m);
        if (titleMatch && !titleMatch[1].trim()) {
          issues.push({
            file,
            line: 2,
            message: 'Frontmatter title is empty',
          });
        }
      }

      return issues;
    },
  },

  equations: {
    severity: SEVERITY.ERROR,
    description: 'No orphan equation placeholders',
    check: async ({ book, chapter: _chapter, track, chapterDir, projectRoot }) => {
      const issues = [];
      const trackConfig = trackConfigFor(book, track);
      const root = projectRoot || PROJECT_ROOT;
      const sourceDir = path.join(root, 'books', book, trackConfig.sourceDir, chapterDir);

      if (!fs.existsSync(sourceDir)) {
        return issues;
      }

      const files = fs.readdirSync(sourceDir).filter((f) => f.endsWith('.md'));

      // Pattern for equation placeholders
      const eqPattern = /\[\[EQ:(\d+)\]\]/g;

      for (const file of files) {
        const filePath = path.join(sourceDir, file);
        const content = fs.readFileSync(filePath, 'utf-8');

        let match;
        while ((match = eqPattern.exec(content)) !== null) {
          const lineNum = content.substring(0, match.index).split('\n').length;
          issues.push({
            file,
            line: lineNum,
            message: `Orphan equation placeholder: ${match[0]}`,
          });
        }
      }

      return issues;
    },
  },

  'equation-notation': {
    severity: SEVERITY.WARNING,
    description: 'Equation numbers use Icelandic notation after localization',
    check: async ({ book, chapter: _chapter, _track, chapterDir, projectRoot }) => {
      const issues = [];
      const root = projectRoot || PROJECT_ROOT;
      const structureDir = path.join(root, 'books', book, '02-structure', chapterDir);

      if (!fs.existsSync(structureDir)) return issues;

      const eqFiles = fs.readdirSync(structureDir).filter((f) => f.endsWith('-equations.json'));

      for (const file of eqFiles) {
        const filePath = path.join(structureDir, file);
        const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));

        for (const [eqId, eq] of Object.entries(data)) {
          if (!eq.mathml) continue;

          const detection = detectMathMLNumberFormat(eq.mathml);

          // Check for mixed notation in source (indicates corruption)
          if (detection.format === 'mixed') {
            issues.push({
              file,
              message: `Equation ${eqId}: mixed US/IS notation in source MathML`,
            });
            continue;
          }

          // Only verify US→IS conversion for equations with US numbers
          if (detection.format !== 'us') continue;

          const localized = localizeNumbersInMathML(eq.mathml);
          const verificationIssues = verifyLocalization(eq.mathml, localized);

          for (const vi of verificationIssues) {
            issues.push({
              file,
              message: `Equation ${eqId}: ${vi.message}`,
            });
          }

          // Idempotency check
          const twice = localizeNumbersInMathML(localized);
          if (localized !== twice) {
            issues.push({
              file,
              message: `Equation ${eqId}: localization is not idempotent (double-application changes output)`,
            });
          }
        }
      }

      return issues;
    },
  },

  images: {
    severity: SEVERITY.WARNING,
    description: 'All referenced images exist',
    check: async ({ book, chapter: _chapter, track, chapterDir, projectRoot }) => {
      const issues = [];
      const trackConfig = trackConfigFor(book, track);
      const root = projectRoot || PROJECT_ROOT;
      const sourceDir = path.join(root, 'books', book, trackConfig.sourceDir, chapterDir);

      if (!fs.existsSync(sourceDir)) {
        return issues;
      }

      const files = fs.readdirSync(sourceDir).filter((f) => f.endsWith('.md'));

      // Pattern for markdown images
      const imgPattern = /!\[([^\]]*)\]\(([^)]+)\)/g;

      for (const file of files) {
        const filePath = path.join(sourceDir, file);
        const content = fs.readFileSync(filePath, 'utf-8');

        let match;
        while ((match = imgPattern.exec(content)) !== null) {
          const imagePath = match[2];

          // Skip external URLs
          if (imagePath.startsWith('http://') || imagePath.startsWith('https://')) {
            continue;
          }

          // Resolve relative path
          const resolvedPath = path.resolve(path.dirname(filePath), imagePath);

          if (!fs.existsSync(resolvedPath)) {
            const lineNum = content.substring(0, match.index).split('\n').length;
            issues.push({
              file,
              line: lineNum,
              message: `Image not found: ${imagePath}`,
            });
          }
        }
      }

      return issues;
    },
  },

  directives: {
    severity: SEVERITY.WARNING,
    description: 'All directive blocks properly closed',
    check: async ({ book, chapter: _chapter, track, chapterDir, projectRoot }) => {
      const issues = [];
      const trackConfig = trackConfigFor(book, track);
      const root = projectRoot || PROJECT_ROOT;
      const sourceDir = path.join(root, 'books', book, trackConfig.sourceDir, chapterDir);

      if (!fs.existsSync(sourceDir)) {
        return issues;
      }

      const files = fs.readdirSync(sourceDir).filter((f) => f.endsWith('.md'));

      for (const file of files) {
        const filePath = path.join(sourceDir, file);
        const content = fs.readFileSync(filePath, 'utf-8');
        const lines = content.split('\n');

        const openDirectives = [];

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i].trim();

          // Opening directive
          const openMatch = line.match(/^:::([a-zA-Z][-a-zA-Z0-9]*)/);
          if (openMatch) {
            openDirectives.push({
              name: openMatch[1],
              line: i + 1,
            });
            continue;
          }

          // Closing marker
          if (line === ':::') {
            if (openDirectives.length > 0) {
              openDirectives.pop();
            }
          }
        }

        // Report unclosed directives
        for (const directive of openDirectives) {
          issues.push({
            file,
            line: directive.line,
            message: `Unclosed directive: :::${directive.name}`,
            fix: 'Run: node tools/repair-directives.js',
          });
        }
      }

      return issues;
    },
  },

  links: {
    severity: SEVERITY.WARNING,
    description: 'No broken internal links',
    check: async ({ book, chapter: _chapter, track, chapterDir, projectRoot }) => {
      const issues = [];
      const trackConfig = trackConfigFor(book, track);
      const root = projectRoot || PROJECT_ROOT;
      const sourceDir = path.join(root, 'books', book, trackConfig.sourceDir, chapterDir);

      if (!fs.existsSync(sourceDir)) {
        return issues;
      }

      const files = fs.readdirSync(sourceDir).filter((f) => f.endsWith('.md'));

      // Collect all defined IDs first
      const definedIds = new Set();
      const idPattern = /\{#([^}]+)\}/g;

      for (const file of files) {
        const filePath = path.join(sourceDir, file);
        const content = fs.readFileSync(filePath, 'utf-8');

        let match;
        while ((match = idPattern.exec(content)) !== null) {
          definedIds.add(match[1]);
        }
      }

      // Check internal links
      const linkPattern = /\[([^\]]*)\]\(#([^)]+)\)/g;

      for (const file of files) {
        const filePath = path.join(sourceDir, file);
        const content = fs.readFileSync(filePath, 'utf-8');

        let match;
        while ((match = linkPattern.exec(content)) !== null) {
          const targetId = match[2];

          if (!definedIds.has(targetId)) {
            const lineNum = content.substring(0, match.index).split('\n').length;
            issues.push({
              file,
              line: lineNum,
              message: `Broken internal link: #${targetId}`,
            });
          }
        }
      }

      return issues;
    },
  },

  'mt-safe-syntax': {
    severity: SEVERITY.WARNING,
    description: 'No remaining MT-safe link syntax',
    check: async ({ book, chapter: _chapter, track, chapterDir, projectRoot }) => {
      const issues = [];
      const trackConfig = trackConfigFor(book, track);
      const root = projectRoot || PROJECT_ROOT;
      const sourceDir = path.join(root, 'books', book, trackConfig.sourceDir, chapterDir);

      if (!fs.existsSync(sourceDir)) {
        return issues;
      }

      const files = fs.readdirSync(sourceDir).filter((f) => f.endsWith('.md'));

      // Pattern for MT-safe link syntax that should have been restored
      const mtSafePattern = /\[([^\]]*)\]\{(url|ref|doc)="[^"]*"\}/g;

      for (const file of files) {
        const filePath = path.join(sourceDir, file);
        const content = fs.readFileSync(filePath, 'utf-8');

        let match;
        while ((match = mtSafePattern.exec(content)) !== null) {
          const lineNum = content.substring(0, match.index).split('\n').length;
          issues.push({
            file,
            line: lineNum,
            message: `Unrestored MT-safe link syntax: ${match[0].substring(0, 50)}...`,
            fix: 'Run: node tools/restore-links.js',
          });
        }
      }

      return issues;
    },
  },

  'status-match': {
    severity: SEVERITY.INFO,
    description: 'File state matches status.json',
    check: async ({ book, chapter: _chapter, track, chapterDir, statusData, projectRoot }) => {
      const issues = [];
      const trackConfig = trackConfigFor(book, track);
      const root = projectRoot || PROJECT_ROOT;
      const sourceDir = path.join(root, 'books', book, trackConfig.sourceDir, chapterDir);

      // Check if status indicates this track should have content
      const status = statusData?.status || {};

      // Map track to status field
      const trackStatusMap = {
        'mt-preview': status.mtOutput?.complete || status.publication?.mtPreview?.complete,
        faithful: status.linguisticReview?.complete,
        localized: status.rendering?.complete || status.publication?.localized?.complete,
      };

      const shouldHaveContent = trackStatusMap[track];
      const hasContent =
        fs.existsSync(sourceDir) &&
        fs.readdirSync(sourceDir).filter((f) => f.endsWith('.md')).length > 0;

      if (shouldHaveContent && !hasContent) {
        issues.push({
          file: 'status.json',
          message: `Status indicates ${track} track complete, but no files found`,
        });
      }

      if (hasContent && !shouldHaveContent) {
        issues.push({
          file: 'status.json',
          message: `Files exist for ${track} track, but status doesn't indicate completion`,
        });
      }

      return issues;
    },
  },

  'figure-numbers': {
    severity: SEVERITY.WARNING,
    description: 'Figure numbers are sequential within chapter (no gaps)',
    check: async ({ book, chapter, track, chapterDir, projectRoot }) => {
      const issues = [];
      const trackConfig = trackConfigFor(book, track);
      const root = projectRoot || PROJECT_ROOT;
      const sourceDir = path.join(root, 'books', book, trackConfig.sourceDir, chapterDir);

      if (!fs.existsSync(sourceDir)) {
        return issues;
      }

      const files = fs
        .readdirSync(sourceDir)
        .filter((f) => f.endsWith('.md'))
        .sort();

      // Collect all figure numbers across the chapter
      const figureNumbers = [];
      const captionPattern = /\*(?:Mynd|Figure)\s+(\d+)\.(\d+):/g;

      for (const file of files) {
        const filePath = path.join(sourceDir, file);
        const content = fs.readFileSync(filePath, 'utf-8');

        let match;
        while ((match = captionPattern.exec(content)) !== null) {
          const chapterNum = parseInt(match[1], 10);
          const figNum = parseInt(match[2], 10);
          const lineNum = content.substring(0, match.index).split('\n').length;

          figureNumbers.push({
            chapter: chapterNum,
            figure: figNum,
            full: `${chapterNum}.${figNum}`,
            file,
            line: lineNum,
          });
        }
      }

      // Sort by figure number
      figureNumbers.sort((a, b) => {
        if (a.chapter !== b.chapter) return a.chapter - b.chapter;
        return a.figure - b.figure;
      });

      // Check for gaps and duplicates
      const expectedChapter = parseInt(chapter, 10);
      let expectedFigure = 1;
      const seen = new Set();

      for (const fig of figureNumbers) {
        const key = fig.full;

        // Check for duplicate
        if (seen.has(key)) {
          issues.push({
            file: fig.file,
            line: fig.line,
            message: `Duplicate figure number: Mynd ${key}`,
          });
        }
        seen.add(key);

        // Check chapter number
        if (fig.chapter !== expectedChapter) {
          issues.push({
            file: fig.file,
            line: fig.line,
            message: `Wrong chapter number: Mynd ${key} (expected chapter ${expectedChapter})`,
          });
        }

        // Check for gap
        if (fig.figure !== expectedFigure && fig.figure > expectedFigure) {
          issues.push({
            file: fig.file,
            line: fig.line,
            message: `Gap in figure numbering: Mynd ${expectedChapter}.${expectedFigure} missing before Mynd ${key}`,
          });
        }

        expectedFigure = Math.max(expectedFigure, fig.figure + 1);
      }

      return issues;
    },
  },

  'cross-references': {
    severity: SEVERITY.WARNING,
    description: 'Cross-references match existing figure/table captions',
    check: async ({ book, chapter: _chapter, track, chapterDir, projectRoot }) => {
      const issues = [];
      const trackConfig = trackConfigFor(book, track);
      const root = projectRoot || PROJECT_ROOT;
      const sourceDir = path.join(root, 'books', book, trackConfig.sourceDir, chapterDir);

      if (!fs.existsSync(sourceDir)) {
        return issues;
      }

      const files = fs
        .readdirSync(sourceDir)
        .filter((f) => f.endsWith('.md'))
        .sort();

      // First pass: collect all figure/table numbers from captions
      const figureIds = new Set();
      const tableIds = new Set();
      const captionPattern = /\*(?:Mynd|Figure)\s+(\d+\.?\d*):.*?\*(?:\{(?:#|id=")([^}"]+))?/g;
      const tableCaptionPattern = /\*(?:Tafla|Table)\s+(\d+\.?\d*):.*?\*(?:\{(?:#|id=")([^}"]+))?/g;

      for (const file of files) {
        const filePath = path.join(sourceDir, file);
        const content = fs.readFileSync(filePath, 'utf-8');

        let match;
        while ((match = captionPattern.exec(content)) !== null) {
          figureIds.add(match[1]);
          if (match[2]) figureIds.add(match[2]);
        }
        while ((match = tableCaptionPattern.exec(content)) !== null) {
          tableIds.add(match[1]);
          if (match[2]) tableIds.add(match[2]);
        }
      }

      // Second pass: check cross-references
      const figRefPattern = /\[sjá mynd\s*(\d+\.?\d*)?\]\(#([^)]+)\)/g;
      const tableRefPattern = /\[sjá töflu\s*(\d+\.?\d*)?\]\(#([^)]+)\)/g;

      for (const file of files) {
        const filePath = path.join(sourceDir, file);
        const content = fs.readFileSync(filePath, 'utf-8');

        let match;
        while ((match = figRefPattern.exec(content)) !== null) {
          const refNumber = match[1];
          const refId = match[2];
          const lineNum = content.substring(0, match.index).split('\n').length;

          // Check if referenced number or ID exists
          if (refNumber && !figureIds.has(refNumber)) {
            issues.push({
              file,
              line: lineNum,
              message: `Cross-reference to non-existent figure: Mynd ${refNumber}`,
            });
          }
          // Also check ID if provided (CNX_Chem_... pattern)
          if (refId && refId.startsWith('CNX_') && !figureIds.has(refId)) {
            // Only warn if no number was provided - the ID might be in the caption
          }
        }

        while ((match = tableRefPattern.exec(content)) !== null) {
          const refNumber = match[1];
          const lineNum = content.substring(0, match.index).split('\n').length;

          if (refNumber && !tableIds.has(refNumber)) {
            issues.push({
              file,
              line: lineNum,
              message: `Cross-reference to non-existent table: Tafla ${refNumber}`,
            });
          }
        }
      }

      return issues;
    },
  },

  'html-placeholder-leaks': {
    severity: SEVERITY.ERROR,
    description: 'No pipeline placeholders leaked into HTML output',
    check: async ({ book, chapter, track, projectRoot }) => {
      const issues = [];
      const trackConfig = trackConfigFor(book, track);
      const root = projectRoot || PROJECT_ROOT;
      const pubDir = path.join(
        root,
        'books',
        book,
        trackConfig.pubDir,
        'chapters',
        pubChapterDirName(chapter)
      );

      if (!fs.existsSync(pubDir)) return issues;

      const htmlFiles = fs.readdirSync(pubDir).filter((f) => f.endsWith('.html'));

      for (const file of htmlFiles) {
        const filePath = path.join(pubDir, file);
        const content = fs.readFileSync(filePath, 'utf-8');

        // Check for [[MATH:N]] placeholders
        const mathLeaks = content.match(/\[\[MATH:\d+\]\]/g) || [];
        if (mathLeaks.length > 0) {
          issues.push({ file, message: `${mathLeaks.length} [[MATH:N]] placeholder(s) in output` });
        }

        // Check for {{SEG:...}} placeholders
        const segLeaks = content.match(/\{\{SEG:[^}]+\}\}/g) || [];
        if (segLeaks.length > 0) {
          issues.push({ file, message: `${segLeaks.length} {{SEG:...}} placeholder(s) in output` });
        }

        // Check for {{LINK:N}} or {{XREF:N}} placeholders
        const linkLeaks = content.match(/\{\{(?:LINK|XREF):\d+\}\}/g) || [];
        if (linkLeaks.length > 0) {
          issues.push({
            file,
            message: `${linkLeaks.length} {{LINK/XREF}} placeholder(s) in output`,
          });
        }

        // Check for unresolved [[EQ:N]] (from old markdown pipeline)
        const eqLeaks = content.match(/\[\[EQ:\d+\]\]/g) || [];
        if (eqLeaks.length > 0) {
          issues.push({ file, message: `${eqLeaks.length} [[EQ:N]] placeholder(s) in output` });
        }

        // Check for B4 inline markers ([[term:]], [[fn:]], [[u:]], [[em:]])
        const inlineLeaks = content.match(/\[\[(?:term|fn|u|em):[^\]]*\]\]/g) || [];
        if (inlineLeaks.length > 0) {
          issues.push({
            file,
            message: `${inlineLeaks.length} B4 inline marker(s) ([[term:/fn:/u:/em:]]) in output`,
          });
        }
      }

      return issues;
    },
  },

  'html-images-exist': {
    severity: SEVERITY.WARNING,
    description: 'All images referenced in HTML output exist',
    check: async ({ book, chapter, track, projectRoot }) => {
      const issues = [];
      const trackConfig = trackConfigFor(book, track);
      const root = projectRoot || PROJECT_ROOT;
      const pubDir = path.join(
        root,
        'books',
        book,
        trackConfig.pubDir,
        'chapters',
        pubChapterDirName(chapter)
      );

      if (!fs.existsSync(pubDir)) return issues;

      const htmlFiles = fs.readdirSync(pubDir).filter((f) => f.endsWith('.html'));
      const checkedImages = new Set();

      for (const file of htmlFiles) {
        const filePath = path.join(pubDir, file);
        const content = fs.readFileSync(filePath, 'utf-8');

        // Find all img src attributes
        const imgPattern = /<img[^>]*src="([^"]+)"/g;
        let match;
        while ((match = imgPattern.exec(content)) !== null) {
          const src = match[1];
          if (src.startsWith('http://') || src.startsWith('https://')) continue;
          if (checkedImages.has(src)) continue;
          checkedImages.add(src);

          // Check in publication directory (for absolute /content/... paths)
          if (src.startsWith('/content/')) {
            const relativeSrc = src.replace(
              new RegExp(`^/content/${book}/chapters/(?:\\d+|appendices)/`),
              ''
            );
            const imgPath = path.join(pubDir, relativeSrc);
            if (!fs.existsSync(imgPath)) {
              // Fallback: check source media directory
              const sourceMediaPath = path.join(
                root,
                'books',
                book,
                '01-source',
                'media',
                path.basename(src)
              );
              if (!fs.existsSync(sourceMediaPath)) {
                issues.push({ file, message: `Image not found: ${src}` });
              }
            }
          }
        }
      }

      return issues;
    },
  },

  'html-non-empty': {
    severity: SEVERITY.ERROR,
    description: 'All rendered HTML files have substantial content',
    check: async ({ book, chapter, track, projectRoot }) => {
      const issues = [];
      const trackConfig = trackConfigFor(book, track);
      const root = projectRoot || PROJECT_ROOT;
      const pubDir = path.join(
        root,
        'books',
        book,
        trackConfig.pubDir,
        'chapters',
        pubChapterDirName(chapter)
      );

      if (!fs.existsSync(pubDir)) return issues;

      const htmlFiles = fs.readdirSync(pubDir).filter((f) => f.endsWith('.html'));

      for (const file of htmlFiles) {
        const filePath = path.join(pubDir, file);
        const content = fs.readFileSync(filePath, 'utf-8');

        // Check file isn't empty
        if (content.trim().length === 0) {
          issues.push({ file, message: 'HTML file is empty' });
          continue;
        }

        // Check for <main> content
        const mainMatch = content.match(/<main>([\s\S]*?)<\/main>/);
        if (!mainMatch || mainMatch[1].trim().length < 50) {
          issues.push({
            file,
            message: `HTML <main> content is too short (${mainMatch ? mainMatch[1].trim().length : 0} chars)`,
          });
        }
      }

      return issues;
    },
  },

  'html-equation-render': {
    severity: SEVERITY.WARNING,
    description: 'All equations rendered successfully (no MathJax errors)',
    check: async ({ book, chapter, track, projectRoot }) => {
      const issues = [];
      const trackConfig = trackConfigFor(book, track);
      const root = projectRoot || PROJECT_ROOT;
      const pubDir = path.join(
        root,
        'books',
        book,
        trackConfig.pubDir,
        'chapters',
        pubChapterDirName(chapter)
      );

      if (!fs.existsSync(pubDir)) return issues;

      const htmlFiles = fs.readdirSync(pubDir).filter((f) => f.endsWith('.html'));

      for (const file of htmlFiles) {
        const filePath = path.join(pubDir, file);
        const content = fs.readFileSync(filePath, 'utf-8');

        // Count equations and check for render errors
        const eqPattern = /<div[^>]*class="equation[^"]*"[^>]*>([\s\S]*?)<\/div>/g;
        let match;
        let total = 0;
        let errors = 0;

        while ((match = eqPattern.exec(content)) !== null) {
          total++;
          const eqContent = match[1];
          if (eqContent.includes('merror') || eqContent.includes('data-mjx-error')) {
            errors++;
          }
        }

        if (errors > 0) {
          issues.push({
            file,
            message: `${errors}/${total} equation(s) have MathJax render errors`,
          });
        }
      }

      return issues;
    },
  },

  'manifest-consistency': {
    severity: SEVERITY.WARNING,
    description: 'Extraction manifests match current source files',
    check: async ({ book, chapter, projectRoot }) => {
      const issues = [];
      const chapterDirName = chapterDir(chapter);
      const root = projectRoot || PROJECT_ROOT;
      const structDir = path.join(root, 'books', book, '02-structure', chapterDirName);
      const sourceDir = path.join(root, 'books', book, '01-source', chapterDirName);

      if (!fs.existsSync(structDir)) return issues;

      const manifestFiles = fs.readdirSync(structDir).filter((f) => f.endsWith('-manifest.json'));

      for (const file of manifestFiles) {
        const manifestPath = path.join(structDir, file);
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
        const moduleId = manifest.moduleId;

        // Check source hash
        const sourcePath = path.join(sourceDir, `${moduleId}.cnxml`);
        if (fs.existsSync(sourcePath)) {
          const sourceContent = fs.readFileSync(sourcePath, 'utf-8');
          const currentHash = crypto
            .createHash('sha256')
            .update(sourceContent)
            .digest('hex')
            .substring(0, 16);
          if (manifest.sourceHash !== currentHash) {
            issues.push({
              file,
              message: `Source ${moduleId}.cnxml has changed since extraction (re-run cnxml-extract)`,
            });
          }
        }

        // Check segment count consistency with segment file
        const segPath = path.join(
          root,
          'books',
          book,
          '02-for-mt',
          chapterDirName,
          `${moduleId}-segments.en.md`
        );
        if (fs.existsSync(segPath)) {
          const segContent = fs.readFileSync(segPath, 'utf-8');
          const segCount = (segContent.match(/<!-- SEG:/g) || []).length;
          if (segCount !== manifest.segmentCount) {
            issues.push({
              file,
              message: `Segment count mismatch: manifest says ${manifest.segmentCount}, file has ${segCount}`,
            });
          }
        }
      }

      return issues;
    },
  },
};

// ============================================================================
// Argument Parsing
// ============================================================================

function parseArgs(args) {
  const result = {
    book: null,
    chapter: null,
    track: 'faithful',
    strict: false,
    json: false,
    fix: false,
    help: false,
    module: null,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    if (arg === '-h' || arg === '--help') {
      result.help = true;
    } else if (arg === '--strict') {
      result.strict = true;
    } else if (arg === '--json') {
      result.json = true;
    } else if (arg === '--fix') {
      result.fix = true;
    } else if (arg === '--track' && args[i + 1]) {
      result.track = args[++i];
    } else if (arg === '--module' && args[i + 1]) {
      // §C82/§C83: detected purely so main() can REJECT it — this tool has no
      // MODULE_OPTION to add (hand-rolled parser, not tools/lib/parseArgs.js).
      result.module = args[++i];
    } else if (!arg.startsWith('-')) {
      if (!result.book) {
        result.book = arg;
      } else if (result.chapter === null) {
        result.chapter = normalizeChapter(arg); // 'appendices'->-1, '5'->5, junk->null
      }
    } else if (result.book && result.chapter === null && normalizeChapter(arg) === -1) {
      // bare "-1" (appendices) after the book positional — starts with '-' but is a chapter, not a flag
      result.chapter = -1;
    }
  }

  return result;
}

function printHelp() {
  console.log(`
validate-chapter.js - Validate chapter structure and content

Usage:
  node tools/validate-chapter.js <book> <chapter> [options]

Arguments:
  book           Book slug (e.g., efnafraedi)
  chapter        Chapter number (e.g., 1, 2, 3)

Options:
  --track <track>   Publication track: mt-preview, faithful, localized (default: faithful)
  --strict          Treat warnings as errors (exit code 1)
  --json            Output as JSON
  --fix             Show fix suggestions
  -h, --help        Show this help message

  --module <id>     NOT SUPPORTED — deliberately rejected. This tool's checks are
                    chapter-scoped (figure-numbers, cross-references); a single
                    module cannot be validated in isolation.

Validation Checks:
  files-exist             Required markdown files are present
  frontmatter             Valid YAML frontmatter with required fields
  equations               No orphan [[EQ:n]] placeholders
  equation-notation       Equation numbers use Icelandic notation
  images                  All referenced images exist
  directives              All ::: blocks properly closed
  links                   No broken internal #id links
  mt-safe-syntax          No remaining [text]{url="..."} syntax
  status-match            File state matches status.json
  html-placeholder-leaks  No pipeline placeholders in HTML output
  html-images-exist       All images in HTML output exist on disk
  html-non-empty          All HTML files have substantial content
  html-equation-render    No MathJax render errors in equations
  manifest-consistency    Extraction manifests match current sources

Examples:
  # Validate chapter 1 for faithful track
  node tools/validate-chapter.js efnafraedi 1 --track faithful

  # Validate with JSON output
  node tools/validate-chapter.js efnafraedi 2 --json

  # Strict mode (warnings fail)
  node tools/validate-chapter.js efnafraedi 1 --strict
`);
}

// ============================================================================
// Main Validation
// ============================================================================

async function validateChapter(options) {
  const { book, chapter, track, strict } = options;
  const root = options.projectRoot || PROJECT_ROOT;

  // Validate track
  if (!trackConfigFor(book, track)) {
    throw new Error(`Invalid track: ${track}. Valid tracks: ${Object.keys(TRACKS).join(', ')}`);
  }

  // Build context
  // Local is `chapterDirName` so it does not shadow the imported chapterDir()
  // helper. The context/results KEY stays `chapterDir` — 11 validators
  // destructure it, and results.chapterDir is part of the --json output that
  // publicationService.validateBeforePublish parses.
  const chapterDirName = chapterDir(chapter);
  const statusPath = path.join(root, 'books', book, 'chapters', chapterDirName, 'status.json');

  let statusData = null;
  if (fs.existsSync(statusPath)) {
    try {
      statusData = JSON.parse(fs.readFileSync(statusPath, 'utf-8'));
    } catch {
      // Ignore parse errors
    }
  }

  const context = {
    book,
    chapter,
    track,
    chapterDir: chapterDirName,
    statusData,
    projectRoot: root,
  };

  const results = {
    book,
    chapter,
    track,
    chapterDir: chapterDirName,
    valid: true,
    checks: {},
    summary: {
      errors: 0,
      warnings: 0,
      info: 0,
      passed: 0,
    },
  };

  // Run each validator
  for (const [name, validator] of Object.entries(VALIDATORS)) {
    try {
      const issues = await validator.check(context);

      results.checks[name] = {
        description: validator.description,
        severity: validator.severity,
        passed: issues.length === 0,
        issues: issues.map((issue) => ({
          ...issue,
          severity: validator.severity,
        })),
      };

      if (issues.length === 0) {
        results.summary.passed++;
      } else {
        if (validator.severity === SEVERITY.ERROR) {
          results.summary.errors += issues.length;
          results.valid = false;
        } else if (validator.severity === SEVERITY.WARNING) {
          results.summary.warnings += issues.length;
          if (strict) {
            results.valid = false;
          }
        } else {
          results.summary.info += issues.length;
        }
      }
    } catch (err) {
      results.checks[name] = {
        description: validator.description,
        severity: validator.severity,
        passed: false,
        error: err.message,
      };
      results.summary.errors++;
      results.valid = false;
    }
  }

  return results;
}

function formatResults(results, options) {
  const { json, fix } = options;

  if (json) {
    return JSON.stringify(results, null, 2);
  }

  const lines = [];

  // Display only — results.chapter itself stays the raw integer -1; this
  // just renders it through the canonical converter so the header reads
  // "appendices" instead of the internal sentinel (same leak class as #321/#322).
  lines.push(
    `Validating ${results.book} chapter ${cliChapterArg(results.chapter)} (${results.track})...`
  );
  lines.push('');

  // Show each check result
  for (const [name, check] of Object.entries(results.checks)) {
    const symbol = check.passed ? '\u2713' : check.severity === 'error' ? '\u2717' : '\u26a0';
    const issueCount = check.issues?.length || 0;

    if (check.passed) {
      lines.push(`${symbol} ${name}: ${check.description}`);
    } else if (check.error) {
      lines.push(`\u2717 ${name}: Error - ${check.error}`);
    } else {
      lines.push(`${symbol} ${name}: ${issueCount} ${check.severity}(s)`);

      // Show issues
      for (const issue of check.issues || []) {
        const location = issue.line ? `${issue.file}:${issue.line}` : issue.file;
        const prefix =
          check.severity === 'error' ? 'ERROR' : check.severity === 'warning' ? 'WARNING' : 'INFO';
        lines.push(`  ${prefix}: ${issue.message} (${location})`);

        if (fix && issue.fix) {
          lines.push(`    Fix: ${issue.fix}`);
        }
      }
    }
  }

  lines.push('');
  lines.push(
    `Summary: ${results.summary.errors} error(s), ${results.summary.warnings} warning(s), ${results.summary.info} info`
  );

  if (results.valid) {
    lines.push('');
    lines.push('Validation PASSED');
  } else {
    lines.push('');
    lines.push('Validation FAILED');
  }

  return lines.join('\n');
}

// ============================================================================
// Main
// ============================================================================

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    printHelp();
    process.exit(0);
  }

  // §C82: chapter 0 is falsy, and this tool's own parser yields null (not 0)
  // for an unparseable chapter — so `=== null` is both necessary and
  // sufficient here, and chapterProvided() does not apply. Before this,
  // `validate-chapter.js efnafraedi-2e 0` printed "Please provide book and
  // chapter" and exited, making chemistry ch00 unvalidatable.
  if (!args.book || args.chapter === null) {
    console.error('Error: Please provide book and chapter');
    console.error('Usage: node tools/validate-chapter.js <book> <chapter> [options]');
    console.error('Use --help for more information');
    process.exit(1);
  }

  // §C82/§C83: this tool's checks are CHAPTER-scoped. `figure-numbers` asserts figure
  // numbers are sequential WITHIN THE CHAPTER, and `cross-references` matches refs
  // against the chapter-wide caption set — neither is computable from one module, so
  // honouring --module would silently produce WRONG answers, which is worse than the
  // silent drop it would replace. Detected and refused, never ignored.
  if (args.module) {
    console.error(
      'Error: --module is not supported by validate-chapter — its checks are chapter-scoped ' +
        '(figure-numbers is sequential within the chapter; cross-references matches the ' +
        "chapter's caption set). Run it per chapter."
    );
    process.exit(2);
  }

  // Check book directory exists
  const bookDir = path.join(PROJECT_ROOT, 'books', args.book);
  if (!fs.existsSync(bookDir)) {
    console.error(`Error: Book directory not found: ${args.book}`);
    process.exit(1);
  }

  try {
    const results = await validateChapter(args);
    const output = formatResults(results, args);

    console.log(output);

    process.exit(results.valid ? 0 : 1);
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}

// Run as CLI when executed directly
const isMainModule =
  process.argv[1] &&
  (process.argv[1] === fileURLToPath(import.meta.url) ||
    process.argv[1].endsWith('/validate-chapter.js'));
if (isMainModule) {
  main();
}

export { validateChapter, parseArgs, formatResults, VALIDATORS, SEVERITY, TRACKS, trackConfigFor };
