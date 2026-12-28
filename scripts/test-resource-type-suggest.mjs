// Run: npm run test:rules
import assert from 'node:assert/strict';
import { suggestResourceType } from '../src/utils/resourceTypeSuggest.ts';

let n = 0;
const t = (name, fn) => { fn(); n += 1; console.log('ok  ', name); };

t('past papers', () => assert.equal(suggestResourceType('Physics O Level Yearly Past Papers 2021-2025'), 'past_paper'));
t('notes', () => assert.equal(suggestResourceType('Biology Revision Notes Series'), 'notes'));
t('notes beat revision (assessment)', () => assert.equal(suggestResourceType('Chemistry revision notes'), 'notes'));
t('flashcards', () => assert.equal(suggestResourceType('Urdu alphabet flash cards'), 'flashcards'));
t('worksheet', () => assert.equal(suggestResourceType('Class 3 Maths Worksheets'), 'worksheet'));
t('printable worksheet is a worksheet', () => assert.equal(suggestResourceType('Printable fractions worksheet'), 'worksheet'));
t('printable', () => assert.equal(suggestResourceType('Islamic colouring pages'), 'printable'));
t('lesson plan', () => assert.equal(suggestResourceType('Class 5 Science Lesson Plan'), 'lesson'));
t('unit plan beats lesson', () => assert.equal(suggestResourceType('Unit plan: Light and sound'), 'unit_plan'));
t('presentation', () => assert.equal(suggestResourceType('Photosynthesis PowerPoint slides'), 'presentation'));
t('chart', () => assert.equal(suggestResourceType('Times tables chart'), 'chart_poster'));
t('certificate', () => assert.equal(suggestResourceType('Student of the month certificate'), 'certificate'));
t('planner', () => assert.equal(suggestResourceType('Teacher weekly planner template'), 'planner'));
t('assessment', () => assert.equal(suggestResourceType('Class 4 English term test'), 'assessment'));
t('game', () => assert.equal(suggestResourceType('Math bingo game'), 'activity_game'));
t('ebook', () => assert.equal(suggestResourceType('Stories for kids ebook'), 'book_ebook'));
t('tags are used', () => assert.equal(suggestResourceType('Class 2 pack', ['flashcards']), 'flashcards'));
t('no guess when nothing matches', () => assert.equal(suggestResourceType('Class 5 Mathematics'), null));
t('empty', () => { assert.equal(suggestResourceType(''), null); assert.equal(suggestResourceType(undefined), null); });
t('whole words only', () => assert.equal(suggestResourceType('Latest testament stories'), null));

console.log(`\n${n} resource-type suggestion checks passed`);
